import {
  billInterviews,
  interviewRequests,
  interviewResponses,
  interviewSettings,
} from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CHAT_TEST_PAGES,
  DRAFT_MARKER,
  PUBLISHED_MARKER,
  seedChatBills,
} from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import type { Database } from "#src/lib/database.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { INTERVIEW_CONSENT_VERSION } from "../../shared/data/interview-consent.ts";
import type { InterviewPrompt } from "../../shared/utils/build-interview-prompt.ts";
import {
  INTERVIEW_SESSION_COOKIE_NAME,
  INTERVIEW_SESSION_HOURLY_LIMIT,
} from "../../shared/utils/interview-settings.ts";
import type { InterviewAi, InterviewAiResult } from "../interview-ai.ts";
import { hashInterviewSessionToken } from "../interview-session.ts";
import {
  createInterview,
  saveInterviewSettings,
  setInterviewIntakeAccepting,
  setInterviewStatus,
} from "../repositories/interview-repository.ts";
import { insertInterviewRequest } from "../repositories/interview-request-repository.ts";
import {
  handleInterviewNext,
  handleInterviewSubmit,
  handleInterviewSummary,
  type InterviewEndpointDeps,
  type InterviewRequest,
} from "./interview-endpoint.ts";

const SITE = "https://example.org";
const TOKEN = "a".repeat(43);
/** 答え・質問・要約の目印。ログ・エラーの応答・使った量の記録に出ないことを確かめる。 */
const ANSWER = "答えの目印：見本の手数料が上がると、通院の回数を減らします";
const QUESTION = "質問の目印：見本の手数料について、どう感じますか？";
const SUMMARY = "要約の目印：手数料が上がると、通院を減らすと答えた。";
const USAGE = {
  inputTokens: 2000,
  outputTokens: 100,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: null,
};

function transcript(answers: number) {
  return Array.from({ length: answers }, (_, index) => [
    { role: "interviewer", content: `${QUESTION}${index + 1}` },
    { role: "participant", content: `${ANSWER}${index + 1}` },
  ]).flat();
}

function payload(
  answers: number,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    pagePath: CHAT_TEST_PAGES.withExplanation,
    consentVersion: INTERVIEW_CONSENT_VERSION,
    transcript: transcript(answers),
    ...extra,
  };
}

function submitPayload(extra: Record<string, unknown> = {}) {
  return payload(5, { stance: "resident", summary: SUMMARY, ...extra });
}

function request(
  body: unknown,
  overrides: Partial<InterviewRequest> = {}
): InterviewRequest {
  return {
    url: `${SITE}/api/interview/next`,
    origin: SITE,
    contentType: "application/json",
    contentLength: undefined,
    cookie: undefined,
    readText: async () =>
      typeof body === "string" ? body : JSON.stringify(body),
    ...overrides,
  };
}

const ok = (output: unknown): InterviewAiResult => ({
  ok: true,
  output,
  usage: USAGE,
});

/** LLM を呼ばない AI。受け取ったプロンプトを残す。 */
function fakeAi(
  overrides: Partial<InterviewAi> = {}
): InterviewAi & { prompts: InterviewPrompt[] } {
  const prompts: InterviewPrompt[] = [];
  const record =
    (result: InterviewAiResult) => async (prompt: InterviewPrompt) => {
      prompts.push(prompt);
      return result;
    };
  return {
    modelId: "claude-haiku-5-5",
    pillarModelId: "claude-sonnet-5-5",
    prompts,
    nextQuestion: record(ok({ done: false, question: QUESTION })),
    summarize: record(ok({ summary: SUMMARY })),
    moderate: record(ok({ personalInfo: false, abuse: false, offTopic: true })),
    suggestPillars: record(ok({ pillars: [] })),
    ...overrides,
  };
}

type Harness = {
  deps: InterviewEndpointDeps;
  logs: string[];
  tasks: Promise<unknown>[];
};

function harness(ai: InterviewAi | null): Harness {
  const logs: string[] = [];
  const tasks: Promise<unknown>[] = [];
  return {
    logs,
    tasks,
    deps: {
      ai,
      now: () => new Date(),
      waitUntil: (promise) => {
        tasks.push(promise);
      },
      logError: (message, name) => {
        logs.push(`${message} ${name}`);
      },
      createToken: () => TOKEN,
    },
  };
}

describe("interview-endpoint", () => {
  let testDb: TestDb;
  let interviewId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    const { withExplanationId } = await seedChatBills(testDb.db);
    interviewId = (await createInterview(
      testDb.db,
      withExplanationId
    )) as number;
    await saveInterviewSettings(
      testDb.db,
      interviewId,
      {
        goal: "見本の手数料が暮らしにどう響くかを知りたい",
        pillars: ["ふだんの使い方", "負担の感じ方", "県に望むこと"],
      },
      "テストの管理者"
    );
  });

  beforeEach(async () => {
    await testDb.db.delete(interviewResponses);
    await testDb.db.delete(interviewRequests);
    await testDb.db.delete(interviewSettings);
    await testDb.db
      .update(billInterviews)
      .set({ status: "closed" })
      .where(eq(billInterviews.id, interviewId));
    await setInterviewStatus(
      testDb.db,
      interviewId,
      "open",
      "テストの管理者",
      new Date()
    );
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function storedRequests() {
    return testDb.db.select().from(interviewRequests);
  }

  it("次の質問を返し、Cookie を発行し、使った量だけを残す（対話は保存しない）", async () => {
    const ai = fakeAi();
    const { deps, logs } = harness(ai);
    const response = await handleInterviewNext(
      testDb.db,
      request(payload(1)),
      deps
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      kind: "question",
      question: QUESTION,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const cookie = response.headers.get("Set-Cookie") ?? "";
    expect(cookie).toContain(`${INTERVIEW_SESSION_COOKIE_NAME}=${TOKEN}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/api/interview");

    // 材料は公開した版だけ。対話はプロンプトに入る。
    const prompt = JSON.stringify(ai.prompts[0]);
    expect(prompt).toContain(PUBLISHED_MARKER);
    expect(prompt).not.toContain(DRAFT_MARKER);
    expect(prompt).toContain(`${ANSWER}1`);

    const rows = await storedRequests();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      interviewId,
      kind: "question",
      outcome: "succeeded",
      sessionHash: await hashInterviewSessionToken(TOKEN),
      inputTokens: 2000,
    });
    expect(JSON.stringify(rows)).not.toContain("目印");
    expect(await testDb.db.select().from(interviewResponses)).toEqual([]);
    expect(logs).toEqual([]);
  });

  it("Cookie があれば発行し直さない。答えが8つそろっていれば、AI を呼ばずに終える", async () => {
    const ai = fakeAi();
    const { deps } = harness(ai);
    const response = await handleInterviewNext(
      testDb.db,
      request(payload(8), {
        cookie: `${INTERVIEW_SESSION_COOKIE_NAME}=${TOKEN}`,
      }),
      deps
    );
    expect(await response.json()).toEqual({ ok: true, kind: "finished" });
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(ai.prompts).toEqual([]);
  });

  it("要約を返す", async () => {
    const { deps } = harness(fakeAi());
    const response = await handleInterviewSummary(
      testDb.db,
      request(payload(5)),
      deps
    );
    expect(await response.json()).toEqual({ ok: true, summary: SUMMARY });
    expect((await storedRequests())[0]).toMatchObject({ kind: "summary" });
  });

  it("答えが5つに満たない要約・送るは 400", async () => {
    const { deps } = harness(fakeAi());
    const summary = await handleInterviewSummary(
      testDb.db,
      request(payload(4)),
      deps
    );
    expect(summary.status).toBe(400);
    const submit = await handleInterviewSubmit(
      testDb.db,
      request({ ...payload(4), stance: null, summary: SUMMARY }),
      deps
    );
    expect(submit.status).toBe(400);
    expect(await submit.json()).toEqual({ ok: false, reason: "invalid" });
  });

  it("Origin・Content-Type・大きさが違えば断り、本文を読まない", async () => {
    const { deps } = harness(fakeAi());
    let read = false;
    const readText = async () => {
      read = true;
      return "{}";
    };
    const crossSite = await handleInterviewNext(
      testDb.db,
      request(null, { origin: "https://evil.example", readText }),
      deps
    );
    expect(crossSite.status).toBe(403);
    const form = await handleInterviewNext(
      testDb.db,
      request(null, {
        contentType: "application/x-www-form-urlencoded",
        readText,
      }),
      deps
    );
    expect(form.status).toBe(415);
    const large = await handleInterviewNext(
      testDb.db,
      request(null, { contentLength: String(1024 * 1024), readText }),
      deps
    );
    expect(large.status).toBe(413);
    expect(read).toBe(false);
    expect(crossSite.headers.get("Set-Cookie")).toBeNull();
  });

  it("同意した文面の版が古ければ 409、議案のページでなければ 404、形が違えば 400", async () => {
    const { deps } = harness(fakeAi());
    const outdated = await handleInterviewNext(
      testDb.db,
      request(payload(0, { consentVersion: "2020-01-01" })),
      deps
    );
    expect(outdated.status).toBe(409);
    expect(await outdated.json()).toEqual({
      ok: false,
      reason: "consent_outdated",
    });
    const notBill = await handleInterviewNext(
      testDb.db,
      request(payload(0, { pagePath: "/corrections" })),
      deps
    );
    expect(notBill.status).toBe(404);
    const broken = await handleInterviewNext(
      testDb.db,
      request(`{"transcript": "${ANSWER}`),
      deps
    );
    expect(broken.status).toBe(400);
    expect(await broken.text()).not.toContain("目印");
  });

  it("インタビューのない議案・下書きの議案は 404", async () => {
    const { deps } = harness(fakeAi());
    for (const pagePath of [
      CHAT_TEST_PAGES.noExplanation,
      CHAT_TEST_PAGES.draftBill,
      CHAT_TEST_PAGES.draftExplanation,
    ]) {
      const response = await handleInterviewNext(
        testDb.db,
        request(payload(0, { pagePath })),
        deps
      );
      expect(response.status).toBe(404);
    }
    expect(await storedRequests()).toEqual([]);
  });

  it("閉じたインタビュー・サイト全体で止めているときは 409（送るも受け付けない）", async () => {
    const { deps } = harness(fakeAi());
    await setInterviewIntakeAccepting(testDb.db, false, "テストの管理者");
    const stopped = await handleInterviewSubmit(
      testDb.db,
      request(submitPayload()),
      deps
    );
    expect(stopped.status).toBe(409);
    expect(await stopped.json()).toEqual({
      ok: false,
      reason: "not_accepting",
    });
    await setInterviewIntakeAccepting(testDb.db, true, "テストの管理者");
    await setInterviewStatus(
      testDb.db,
      interviewId,
      "closed",
      "テストの管理者",
      new Date()
    );
    const closed = await handleInterviewNext(
      testDb.db,
      request(payload(0)),
      deps
    );
    expect(closed.status).toBe(409);
    expect(await testDb.db.select().from(interviewResponses)).toEqual([]);
  });

  it("キーがなければ、質問と要約は 503。送るは受け付け、AI の確認を「失敗」にする", async () => {
    const { deps, tasks } = harness(null);
    const next = await handleInterviewNext(
      testDb.db,
      request(payload(0)),
      deps
    );
    expect(next.status).toBe(503);
    expect(next.headers.get("Set-Cookie")).toBeNull();
    const submit = await handleInterviewSubmit(
      testDb.db,
      request(submitPayload()),
      deps
    );
    expect(submit.status).toBe(200);
    await Promise.all(tasks);
    const [row] = await testDb.db.select().from(interviewResponses);
    expect(row).toMatchObject({
      aiCheckStatus: "failed",
      aiCheckErrorKind: "LLM のキーがない",
    });
  });

  it("送ると、対話・要約・立場・同意の版を保存し、応答のあとに AI に確かめさせる", async () => {
    const ai = fakeAi();
    const { deps, tasks, logs } = harness(ai);
    const response = await handleInterviewSubmit(
      testDb.db,
      request(submitPayload()),
      deps
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(tasks).toHaveLength(1);
    await Promise.all(tasks);

    const [row] = await testDb.db.select().from(interviewResponses);
    expect(row).toMatchObject({
      interviewId,
      summary: SUMMARY,
      stance: "resident",
      answerCount: 5,
      consentVersion: INTERVIEW_CONSENT_VERSION,
      reviewStatus: "pending",
      aiCheckStatus: "done",
      aiFlags: ["off_topic"],
    });
    expect(row.transcript).toHaveLength(10);
    // 回答に、セッションを見分ける値を持たない。
    expect(
      Object.keys(row).filter((key) => /session|ipAddress|userAgent/i.test(key))
    ).toEqual([]);

    const kinds = (await storedRequests()).map((r) => r.kind).sort();
    expect(kinds).toEqual(["moderation", "submit"]);
    expect(JSON.stringify(await storedRequests())).not.toContain("目印");
    expect(logs).toEqual([]);
  });

  it("AI の答えが使えなければ 502 にし、失敗として記録する", async () => {
    const { deps } = harness(
      fakeAi({
        nextQuestion: async () => ok({ done: false, question: "" }),
      })
    );
    const response = await handleInterviewNext(
      testDb.db,
      request(payload(1)),
      deps
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ ok: false, reason: "ai_failed" });
    expect((await storedRequests())[0]).toMatchObject({
      outcome: "failed",
      errorKind: "出力が使えない",
    });
  });

  it("答えが5つそろう前に、AI が終えようとしても終えない", async () => {
    const { deps } = harness(
      fakeAi({ nextQuestion: async () => ok({ done: true, question: "" }) })
    );
    const response = await handleInterviewNext(
      testDb.db,
      request(payload(2)),
      deps
    );
    expect(response.status).toBe(502);
  });

  it("セッションの1時間の上限に達したら、AI を呼ばずに 429 と Retry-After を返す", async () => {
    const ai = fakeAi();
    const { deps } = harness(ai);
    const hash = await hashInterviewSessionToken(TOKEN);
    // 10分前の分。サイト全体の1分の上限には当たらない。
    const earlier = new Date(Date.now() - 10 * 60 * 1000);
    for (let i = 0; i < INTERVIEW_SESSION_HOURLY_LIMIT; i++) {
      await insertInterviewRequest(testDb.db, {
        interviewId,
        kind: "question",
        sessionHash: hash,
        modelId: "claude-haiku-5-5",
        now: earlier,
      });
    }
    const response = await handleInterviewNext(
      testDb.db,
      request(payload(0), {
        cookie: `${INTERVIEW_SESSION_COOKIE_NAME}=${TOKEN}`,
      }),
      deps
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "session_hourly",
    });
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(ai.prompts).toEqual([]);
  });

  it("保存に失敗したら 500 にし、エラーの種類だけを記録する（本文を出さない）", async () => {
    const failing = new Proxy(testDb.db, {
      get(target, property, receiver) {
        if (property === "insert") {
          return () => {
            throw new TypeError(`保存できない: ${SUMMARY}`);
          };
        }
        return Reflect.get(target, property, receiver);
      },
    }) as Database;
    const { deps, logs, tasks } = harness(fakeAi());
    const response = await handleInterviewSubmit(
      failing,
      request(submitPayload()),
      deps
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("目印");
    expect(logs).toEqual(["AI インタビューの回答を保存できなかった TypeError"]);
    expect(tasks).toEqual([]);
  });
});
