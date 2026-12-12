import { interviewRequests, interviewResponses } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  DRAFT_MARKER,
  PUBLISHED_MARKER,
  seedChatBills,
} from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { InterviewPrompt } from "../../shared/utils/build-interview-prompt.ts";
import type { InterviewAi, InterviewAiResult } from "../interview-ai.ts";
import { createInterview } from "../repositories/interview-repository.ts";
import {
  findInterviewResponseForAdmin,
  insertInterviewResponse,
} from "../repositories/interview-response-repository.ts";
import {
  retryInterviewModeration,
  suggestInterviewPillars,
} from "./interview-ai-calls.ts";
import { handlePillarSuggestionRequest } from "./pillar-suggestion-endpoint.ts";

const SITE = "https://example.org";
const GOAL = "聞きたいことの目印：見本の手数料の負担";
const USAGE = {
  inputTokens: 4000,
  outputTokens: 300,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: 100,
};

function fakeAi(results: {
  moderate?: InterviewAiResult;
  suggestPillars?: InterviewAiResult;
}): InterviewAi & { prompts: InterviewPrompt[] } {
  const prompts: InterviewPrompt[] = [];
  const unused = async (): Promise<InterviewAiResult> => {
    throw new Error("呼ばない");
  };
  return {
    modelId: "claude-haiku-5-5",
    pillarModelId: "claude-sonnet-5-5",
    prompts,
    nextQuestion: unused,
    summarize: unused,
    moderate: async (prompt) => {
      prompts.push(prompt);
      return results.moderate ?? { ok: false, kind: "未設定", usage: null };
    },
    suggestPillars: async (prompt) => {
      prompts.push(prompt);
      return (
        results.suggestPillars ?? { ok: false, kind: "未設定", usage: null }
      );
    },
  };
}

describe("interview-ai-calls", () => {
  let testDb: TestDb;
  let billId: number;
  let interviewId: number;
  const deps = { now: () => new Date("2026-12-11T01:00:00Z") };

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ withExplanationId: billId } = await seedChatBills(testDb.db));
    interviewId = (await createInterview(testDb.db, billId)) as number;
  });

  beforeEach(async () => {
    await testDb.db.delete(interviewResponses);
    await testDb.db.delete(interviewRequests);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function insertResponse() {
    return insertInterviewResponse(testDb.db, {
      interviewId,
      transcript: Array.from({ length: 5 }, (_, i) => [
        { role: "interviewer" as const, content: `質問${i}` },
        { role: "participant" as const, content: `答え${i}` },
      ]).flat(),
      summary: "要約",
      stance: null,
      consentVersion: "2026-12-11",
      now: new Date("2026-12-11T00:00:00Z"),
    });
  }

  it("AI の確認をやり直すと、印を書き、使った量を残す（材料は公開した版の見出しと要約）", async () => {
    const id = await insertResponse();
    const ai = fakeAi({
      moderate: {
        ok: true,
        output: { personalInfo: true, abuse: false, offTopic: false },
        usage: USAGE,
      },
    });
    expect(
      await retryInterviewModeration(
        testDb.db,
        ai,
        { responseId: id, billId },
        deps
      )
    ).toEqual({ ok: true });
    expect(await findInterviewResponseForAdmin(testDb.db, id)).toMatchObject({
      aiCheckStatus: "done",
      aiFlags: ["personal_info"],
    });
    const prompt = JSON.stringify(ai.prompts[0]);
    expect(prompt).toContain("見本の手数料が変わります");
    expect(prompt).not.toContain(PUBLISHED_MARKER);
    expect(prompt).not.toContain(DRAFT_MARKER);
    const [request] = await testDb.db.select().from(interviewRequests);
    expect(request).toMatchObject({
      kind: "moderation",
      outcome: "succeeded",
      sessionHash: null,
    });
    expect(request.estimatedCostMicroUsd).toBeGreaterThan(0);
  });

  it("AI の確認が失敗したら「失敗」にし、エラーの種類を残す。回答はそのまま", async () => {
    const id = await insertResponse();
    await retryInterviewModeration(
      testDb.db,
      fakeAi({ moderate: { ok: true, output: { wrong: 1 }, usage: null } }),
      { responseId: id, billId },
      deps
    );
    expect(await findInterviewResponseForAdmin(testDb.db, id)).toMatchObject({
      aiCheckStatus: "failed",
      aiCheckErrorKind: "出力の形が違う",
      summary: "要約",
    });
    expect(
      await retryInterviewModeration(
        testDb.db,
        fakeAi({}),
        { responseId: id + 100, billId },
        deps
      )
    ).toEqual({ notFound: true });
  });

  it("柱の案を返す（保存しない）。空と長すぎるものを外し、5つまで", async () => {
    const ai = fakeAi({
      suggestPillars: {
        ok: true,
        output: {
          pillars: [
            "案1",
            " ",
            "案2",
            "案3",
            "長".repeat(200),
            "案4",
            "案5",
            "案6",
          ],
        },
        usage: USAGE,
      },
    });
    const result = await suggestInterviewPillars(
      testDb.db,
      ai,
      { interviewId, billId, goal: GOAL },
      deps
    );
    expect(result).toEqual({
      ok: true,
      pillars: ["案1", "案2", "案3", "案4", "案5"],
    });
    expect(JSON.stringify(ai.prompts[0])).toContain(GOAL);
    const [request] = await testDb.db.select().from(interviewRequests);
    expect(request).toMatchObject({
      kind: "pillar_suggestion",
      modelId: "claude-sonnet-5-5",
    });
    expect(JSON.stringify(request)).not.toContain("目印");
  });

  it("柱の案の API: Origin・形・キー・インタビューを確かめ、結果を JSON で返す", async () => {
    const base = {
      url: `${SITE}/api/admin/interviews/1/pillar-suggestions`,
      origin: SITE,
      contentType: "application/json",
      contentLength: undefined,
      cookie: undefined,
      readText: async () => JSON.stringify({ goal: GOAL }),
    };
    const ai = fakeAi({
      suggestPillars: {
        ok: true,
        output: { pillars: ["案1", "案2", "案3"] },
        usage: USAGE,
      },
    });
    const call = (
      request: Partial<typeof base>,
      options: { id?: number; ai?: InterviewAi | null } = {}
    ) =>
      handlePillarSuggestionRequest(
        testDb.db,
        { ...base, ...request },
        {
          interviewId: options.id ?? interviewId,
          ai: options.ai === undefined ? ai : options.ai,
          now: deps.now,
        }
      );
    expect((await call({ origin: "https://evil.example" })).status).toBe(403);
    expect((await call({ readText: async () => "{" })).status).toBe(400);
    expect((await call({}, { ai: null })).status).toBe(503);
    expect((await call({}, { id: interviewId + 100 })).status).toBe(404);
    const okResponse = await call({});
    expect(okResponse.status).toBe(200);
    expect(await okResponse.json()).toEqual({
      ok: true,
      pillars: ["案1", "案2", "案3"],
    });
    const failed = await call({}, { ai: fakeAi({}) });
    expect(failed.status).toBe(502);
  });
});
