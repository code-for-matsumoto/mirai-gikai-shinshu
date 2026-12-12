import {
  auditLogs,
  interviewReportRuns,
  interviewReports,
  interviewResponses,
} from "@schema";
import { eq, inArray } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { seedChatBills } from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { updateBillPublishStatus } from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { InterviewReportPrompt } from "../../shared/utils/build-interview-report-prompt.ts";
import { interviewReportAuditEntry } from "../../shared/utils/interview-audit-entries.ts";
import type { InterviewReportOutput } from "../../shared/utils/interview-report-output.ts";
import type { InterviewReportGenerator } from "../interview-report-generator.ts";
import { createInterview } from "../repositories/interview-repository.ts";
import {
  findInterviewReportForAdmin,
  findPublishedInterviewReport,
  hasPublishedInterviewReport,
  publishInterviewReport,
  saveInterviewReportDraft,
  unpublishInterviewReport,
} from "../repositories/interview-report-repository.ts";
import {
  findInterviewReportRunsForInterview,
  findRecentInterviewReportRuns,
  findRunningInterviewReportRun,
  summarizeInterviewReportUsage,
} from "../repositories/interview-report-run-repository.ts";
import {
  insertInterviewResponse,
  reviewInterviewResponse,
} from "../repositories/interview-response-repository.ts";
import {
  reconcileInterviewReportRuns,
  startInterviewReport,
} from "./interview-report-runs.ts";
import {
  loadInterviewPage,
  loadInterviewReportLink,
  loadInterviewReportPage,
} from "./public-interview-pages.ts";
import { runInterviewReport } from "./run-interview-report.ts";

// AI インタビューの集計レポート（#89）の、起動・作成・保存・公開・公開ページを、実物の D1 で
// 確かめる。LLM は呼ばない（generator を差し替える）。回答は、テストのために書いた架空の文。

const ACTOR = { id: "admin-1", name: "管理者" };
const SESSION_SLUG = "2026-11-regular";
const BILL_SLUG = "governor-1";
const BILL_KEY = {
  sessionKind: "regular" as const,
  year: 2026,
  month: 11,
  numberSeries: "governor" as const,
  number: 1,
};

/** 回答の目印。含めた回答はプロンプトに入り、含めない回答は入らない。どれも記録には残らない。 */
const INCLUDED_A = "含めた回答Aの答え（見本の窓口を夕方まで開けてほしい）";
const INCLUDED_B = "含めた回答Bの答え（見本の手続きの紙を減らしてほしい）";
/** 公開できる数（5件）にそろえるために、あとから含める回答。 */
const INCLUDED_MORE = [
  "含めた回答Cの答え（見本のバスの本数を増やしてほしい）",
  "含めた回答Dの答え（見本の説明会を夜にも開いてほしい）",
  "含めた回答Eの答え（見本の申し込みをネットでもできるようにしてほしい）",
];
const PENDING = "確認待ちの回答の答え（材料に入らない）";
const EXCLUDED = "含めない回答の答え（材料に入らない）";

const OUTPUT: InterviewReportOutput = {
  overview: "窓口の時間と手続きの手間についての声が寄せられた。",
  themes: [
    {
      title: "窓口の時間",
      prevalence: "some",
      body: "働いている人が窓口に行ける時間を広げてほしいという声があった。",
    },
  ],
  divergences: [],
  notes: ["回答の数が少ないので、傾向として読まないでほしい。"],
};

const USAGE = {
  inputTokens: 5_000,
  outputTokens: 1_200,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 300,
};

function transcript(answer: string) {
  return Array.from({ length: 5 }, (_, index) => [
    { role: "interviewer" as const, content: `質問${index + 1}` },
    { role: "participant" as const, content: `${answer}${index + 1}` },
  ]).flat();
}

function fakeGenerator(
  result: Awaited<ReturnType<InterviewReportGenerator["generate"]>>
) {
  const prompts: InterviewReportPrompt[] = [];
  const generator: InterviewReportGenerator = {
    modelId: "claude-sonnet-5-5",
    generate: async (prompt) => {
      prompts.push(prompt);
      return result;
    },
  };
  return { generator, prompts };
}

describe("AI インタビューの集計レポート", () => {
  let testDb: TestDb;
  let billId: number;
  let interviewId: number;
  let instanceNumber = 0;
  const responseIds: Record<string, number> = {};

  async function start(now = new Date()) {
    instanceNumber += 1;
    const id = `report-instance-${instanceNumber}`;
    const created: { id: string; runId: number }[] = [];
    const result = await startInterviewReport(
      testDb.db,
      { interviewId, actor: ACTOR },
      {
        create: async (input) => {
          created.push(input);
        },
        newId: () => id,
        now,
      }
    );
    return { id, result, created };
  }

  /** 回答を足して「含める」にし、レポートを作り直す（LLM は差し替え）。 */
  async function includeAndRegenerate(answers: string[], at: string) {
    for (const answer of answers) {
      const id = await insert(answer, null, at);
      responseIds[answer] = id;
      await reviewInterviewResponse(
        testDb.db,
        id,
        "included",
        ACTOR,
        new Date()
      );
    }
    const { id, created } = await start();
    const { generator } = fakeGenerator({
      ok: true,
      output: OUTPUT,
      usage: USAGE,
    });
    await runInterviewReport(
      testDb.db,
      { workflowInstanceId: id, runId: created[0].runId },
      generator
    );
    return findInterviewReportForAdmin(testDb.db, interviewId);
  }

  async function insert(answer: string, stance: "resident" | null, at: string) {
    return insertInterviewResponse(testDb.db, {
      interviewId,
      transcript: transcript(answer),
      summary: `${answer}の要約`,
      stance,
      consentVersion: "2026-12-11",
      now: new Date(at),
    });
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    const { withExplanationId } = await seedChatBills(testDb.db);
    billId = withExplanationId;
    interviewId = (await createInterview(testDb.db, billId)) as number;
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("「含める」とした回答がなければ、起動しない", async () => {
    responseIds.pending = await insert(PENDING, null, "2026-12-09T01:00:00Z");
    const { result, created } = await start();
    expect(result).toEqual({ ok: false, reason: "no_responses" });
    expect(created).toHaveLength(0);
    expect(await findRunningInterviewReportRun(testDb.db, interviewId)).toBe(
      null
    );
  });

  it("起動すると、含めた回答の番号と数・文字数だけを記録に置く。実行中は2つめを起動しない", async () => {
    responseIds.a = await insert(
      INCLUDED_A,
      "resident",
      "2026-12-10T01:00:00Z"
    );
    responseIds.b = await insert(INCLUDED_B, null, "2026-12-11T15:30:00Z");
    responseIds.excluded = await insert(
      EXCLUDED,
      "resident",
      "2026-12-10T02:00:00Z"
    );
    const now = new Date("2026-12-12T00:00:00Z");
    for (const key of ["a", "b"]) {
      await reviewInterviewResponse(
        testDb.db,
        responseIds[key],
        "included",
        ACTOR,
        now
      );
    }
    await reviewInterviewResponse(
      testDb.db,
      responseIds.excluded,
      "excluded",
      ACTOR,
      now
    );

    const { id, result, created } = await start();
    expect(result).toEqual({
      ok: true,
      workflowInstanceId: id,
      responseCount: 2,
    });
    // Workflow の引数は、実行の ID だけ。
    expect(created).toEqual([{ id, runId: expect.any(Number) }]);
    const running = await findRunningInterviewReportRun(testDb.db, interviewId);
    expect(running).toMatchObject({ workflowInstanceId: id, responseCount: 2 });
    expect(running?.responseIds).toEqual(
      [responseIds.a, responseIds.b].sort((x, y) => x - y)
    );
    expect(running?.materialLength).toBeGreaterThan(0);
    expect((await start()).result).toEqual({ ok: false, reason: "running" });

    // できあがり: 含めた回答だけをプロンプトに入れ、レポートの書きかけの版に保存する。
    const { generator, prompts } = fakeGenerator({
      ok: true,
      output: OUTPUT,
      usage: USAGE,
    });
    const runId = created[0].runId;
    // 実行の ID が合わなければ、何もしない。
    expect(
      (
        await runInterviewReport(
          testDb.db,
          { workflowInstanceId: id, runId: runId + 100 },
          generator
        )
      ).status
    ).toBe("skipped");
    const summary = await runInterviewReport(
      testDb.db,
      { workflowInstanceId: id, runId },
      generator
    );
    expect(summary).toEqual({
      status: "succeeded",
      inputTokens: 5_000,
      outputTokens: 1_200,
    });
    expect(prompts).toHaveLength(1);
    expect(prompts[0].prompt).toContain(INCLUDED_A);
    expect(prompts[0].prompt).toContain(INCLUDED_B);
    expect(prompts[0].prompt).not.toContain(PENDING);
    expect(prompts[0].prompt).not.toContain(EXCLUDED);

    const report = await findInterviewReportForAdmin(testDb.db, interviewId);
    expect(report).toMatchObject({
      content: OUTPUT,
      publishStatus: "draft",
      revision: 1,
      modelId: "claude-sonnet-5-5",
      // 件数・期間・立場ごとの数は、DB の回答から数える（AI に数えさせない）。
      stats: {
        responseCount: 2,
        firstSubmittedAt: "2026-12-10T01:00:00Z",
        lastSubmittedAt: "2026-12-11T15:30:00Z",
        stanceCounts: {
          directly_affected: 0,
          professional: 0,
          resident: 1,
          other: 0,
          none: 1,
        },
      },
    });
    expect(report?.materialResponseIds).toEqual(running?.responseIds);
    // もう一度呼んでも、二重には作らない。
    expect(
      (
        await runInterviewReport(
          testDb.db,
          { workflowInstanceId: id, runId },
          generator
        )
      ).status
    ).toBe("skipped");
    expect(prompts).toHaveLength(1);
  });

  it("実行の記録には、回答とレポートの本文を残さない", async () => {
    const rows = await testDb.db.select().from(interviewReportRuns);
    const json = JSON.stringify(rows);
    for (const marker of [
      INCLUDED_A,
      INCLUDED_B,
      "含めた回答",
      OUTPUT.overview,
    ]) {
      expect(json).not.toContain(marker);
    }
    expect(rows[0]).toMatchObject({
      status: "succeeded",
      inputTokens: 5_000,
      outputTokens: 1_200,
      reasoningTokens: 300,
    });
    expect(rows[0].estimatedCostMicroUsd).toBeGreaterThan(0);
  });

  it("公開する前は、公開ページ用の読み出しに出ない", async () => {
    expect(await findPublishedInterviewReport(testDb.db, BILL_KEY)).toBeNull();
    expect(await hasPublishedInterviewReport(testDb.db, BILL_KEY)).toBe(false);
    expect(
      await loadInterviewReportPage(testDb.db, SESSION_SLUG, BILL_SLUG)
    ).toBeNull();
  });

  it("もとにした回答が5件より少なければ公開しない（SQL の条件と CHECK 制約でも止める）", async () => {
    // 含める回答を4件にして作り直す。
    const report = await includeAndRegenerate(
      INCLUDED_MORE.slice(0, 2),
      "2026-12-10T12:00:00Z"
    );
    expect(report?.stats.responseCount).toBe(4);
    expect(report?.revision).toBe(2);
    expect(
      await publishInterviewReport(testDb.db, {
        interviewId,
        checkedRevision: 2,
      })
    ).toEqual({ kind: "too_few_responses" });
    expect(
      (await findInterviewReportForAdmin(testDb.db, interviewId))?.publishStatus
    ).toBe("draft");
    // 判定をすり抜けて書いても、DB の CHECK 制約が、4件の公開した版を止める。
    await expect(
      testDb.db
        .update(interviewReports)
        .set({
          publishStatus: "published",
          publishedContent: OUTPUT,
          publishedStats: report?.stats,
          publishedAt: "2026-12-12T00:00:00Z",
          firstPublishedAt: "2026-12-12T00:00:00Z",
        })
        .where(eq(interviewReports.interviewId, interviewId))
    ).rejects.toThrow();
    expect(await findPublishedInterviewReport(testDb.db, BILL_KEY)).toBeNull();
    expect(await hasPublishedInterviewReport(testDb.db, BILL_KEY)).toBe(false);
  });

  it("版数が違えば保存も公開もしない。5件あれば公開でき、公開した版と件数だけを公開ページに出す", async () => {
    const regenerated = await includeAndRegenerate(
      INCLUDED_MORE.slice(2),
      "2026-12-11T00:00:00Z"
    );
    expect(regenerated?.stats.responseCount).toBe(5);
    expect(regenerated?.revision).toBe(3);
    const edited = { ...OUTPUT, overview: "直したまとめ。" };
    expect(
      await saveInterviewReportDraft(testDb.db, {
        interviewId,
        checkedRevision: 0,
        content: edited,
        editorName: ACTOR.name,
      })
    ).toBe(false);
    expect(
      await saveInterviewReportDraft(testDb.db, {
        interviewId,
        checkedRevision: 3,
        content: edited,
        editorName: ACTOR.name,
      })
    ).toBe(true);
    expect(
      await publishInterviewReport(testDb.db, {
        interviewId,
        checkedRevision: 3,
      })
    ).toEqual({ kind: "stale" });
    expect(
      await publishInterviewReport(testDb.db, {
        interviewId,
        checkedRevision: 4,
      })
    ).toEqual({ kind: "published" });

    const page = await loadInterviewReportPage(
      testDb.db,
      SESSION_SLUG,
      BILL_SLUG
    );
    expect(page).toMatchObject({
      session: { name: "令和8年11月定例会", slug: SESSION_SLUG },
      bill: { numberLabel: "第1号", slug: BILL_SLUG },
      content: edited,
      stats: { responseCount: 5 },
      period: "令和8年12月10日〜令和8年12月12日",
      fewResponses: true,
      interviewOpen: false,
    });
    // 回答の本文と、回答の番号は返さない。
    const json = JSON.stringify(page);
    for (const marker of [
      INCLUDED_A,
      INCLUDED_B,
      ...INCLUDED_MORE,
      PENDING,
      EXCLUDED,
    ]) {
      expect(json).not.toContain(marker);
    }
    expect(json).not.toContain("materialResponseIds");
    expect(
      await loadInterviewReportLink(testDb.db, SESSION_SLUG, BILL_SLUG)
    ).toBe(true);
    expect(
      (await loadInterviewPage(testDb.db, SESSION_SLUG, BILL_SLUG))
        ?.reportPublished
    ).toBe(true);
  });

  it("作り直しても、公開し直すまで公開ページは変わらない", async () => {
    const { id, created } = await start();
    const { generator } = fakeGenerator({
      ok: true,
      output: { ...OUTPUT, overview: "作り直したまとめ。" },
      usage: USAGE,
    });
    await runInterviewReport(
      testDb.db,
      { workflowInstanceId: id, runId: created[0].runId },
      generator
    );
    const report = await findInterviewReportForAdmin(testDb.db, interviewId);
    expect(report?.content.overview).toBe("作り直したまとめ。");
    expect(report?.editedByName).toBeNull();
    expect(report?.revision).toBe(5);
    expect(
      (await findPublishedInterviewReport(testDb.db, BILL_KEY))?.content
        .overview
    ).toBe("直したまとめ。");
    expect(
      await publishInterviewReport(testDb.db, {
        interviewId,
        checkedRevision: 5,
      })
    ).toEqual({ kind: "updated" });
    expect(
      (await findPublishedInterviewReport(testDb.db, BILL_KEY))?.content
        .overview
    ).toBe("作り直したまとめ。");
  });

  it("議案が下書きなら、公開したレポートも出さない", async () => {
    await updateBillPublishStatus(testDb.db, billId, "draft");
    expect(await findPublishedInterviewReport(testDb.db, BILL_KEY)).toBeNull();
    expect(await hasPublishedInterviewReport(testDb.db, BILL_KEY)).toBe(false);
    await updateBillPublishStatus(testDb.db, billId, "published");
    expect(await hasPublishedInterviewReport(testDb.db, BILL_KEY)).toBe(true);
  });

  it("材料にした回答が「含めない」に変わっていたら、残った回答だけで作る。1件も残らなければ失敗にする", async () => {
    const { id, created } = await start();
    await reviewInterviewResponse(
      testDb.db,
      responseIds.b,
      "excluded",
      ACTOR,
      new Date()
    );
    const { generator, prompts } = fakeGenerator({
      ok: true,
      output: OUTPUT,
      usage: USAGE,
    });
    await runInterviewReport(
      testDb.db,
      { workflowInstanceId: id, runId: created[0].runId },
      generator
    );
    expect(prompts[0].prompt).toContain(INCLUDED_A);
    expect(prompts[0].prompt).not.toContain(INCLUDED_B);
    expect(
      (await findInterviewReportForAdmin(testDb.db, interviewId))?.stats
        .responseCount
    ).toBe(4);
    // 4件に減った書きかけの版は公開できない（公開している5件の版は、そのまま出る）。
    const shrunk = await findInterviewReportForAdmin(testDb.db, interviewId);
    expect(
      await publishInterviewReport(testDb.db, {
        interviewId,
        checkedRevision: shrunk?.revision ?? 0,
      })
    ).toEqual({ kind: "too_few_responses" });
    expect(
      (await findPublishedInterviewReport(testDb.db, BILL_KEY))?.stats
        .responseCount
    ).toBe(5);

    const next = await start();
    const remaining = [
      responseIds.a,
      ...INCLUDED_MORE.map((answer) => responseIds[answer]),
    ];
    await testDb.db
      .update(interviewResponses)
      .set({ reviewStatus: "excluded" })
      .where(inArray(interviewResponses.id, remaining));
    const second = fakeGenerator({ ok: true, output: OUTPUT, usage: USAGE });
    expect(
      (
        await runInterviewReport(
          testDb.db,
          { workflowInstanceId: next.id, runId: next.created[0].runId },
          second.generator
        )
      ).status
    ).toBe("failed");
    expect(second.prompts).toHaveLength(0);
    const [latest] = await findInterviewReportRunsForInterview(
      testDb.db,
      interviewId
    );
    expect(latest.errorMessage).toBe(
      "材料にする「含める」の回答が残っていなかった"
    );
    for (const id of remaining) {
      await reviewInterviewResponse(
        testDb.db,
        id,
        "included",
        ACTOR,
        new Date()
      );
    }
  });

  it("出力の形が違えば失敗にし、決まった文だけを残す。レポートは変えない", async () => {
    const before = await findInterviewReportForAdmin(testDb.db, interviewId);
    const { id, created } = await start();
    const { generator } = fakeGenerator({
      ok: true,
      output: { overview: INCLUDED_A, themes: [] },
      usage: USAGE,
    });
    expect(
      (
        await runInterviewReport(
          testDb.db,
          { workflowInstanceId: id, runId: created[0].runId },
          generator
        )
      ).status
    ).toBe("failed");
    const [latest] = await findInterviewReportRunsForInterview(
      testDb.db,
      interviewId
    );
    expect(latest.status).toBe("failed");
    expect(latest.errorMessage).toContain("出力の検査で問題が見つかった");
    expect(latest.errorMessage).not.toContain(INCLUDED_A);
    expect(latest.inputTokens).toBe(5_000);
    expect(await findInterviewReportForAdmin(testDb.db, interviewId)).toEqual(
      before
    );
  });

  it("実行の記録と使った量を、AI の使用量の画面に出す", async () => {
    const runs = await findRecentInterviewReportRuns(testDb.db);
    expect(runs[0]).toMatchObject({
      interviewId,
      bill: { id: billId, numberSeries: "governor", number: 1 },
      session: { kind: "regular", year: 2026, month: 11 },
    });
    const usage = await summarizeInterviewReportUsage(
      testDb.db,
      "2000-01-01T00:00:00Z"
    );
    // 本文の検査で止まったもの（LLM を呼ばなかった）は数えない分、トークンは呼んだ回だけ。
    expect(usage.runs).toBe(runs.length);
    expect(usage.inputTokens).toBe(5_000 * 6);
  });

  it("終わらない実行は失敗にする", async () => {
    const { id } = await start();
    await reconcileInterviewReportRuns(
      testDb.db,
      async () => ({ status: "errored" }),
      new Date()
    );
    const runs = await findInterviewReportRunsForInterview(
      testDb.db,
      interviewId
    );
    expect(runs.find((run) => run.workflowInstanceId === id)?.status).toBe(
      "failed"
    );
    expect(await findRunningInterviewReportRun(testDb.db, interviewId)).toBe(
      null
    );
  });

  it("非公開に戻すと、公開ページから消える（2度目は何もしない）。操作の記録に本文は残らない", async () => {
    expect(await unpublishInterviewReport(testDb.db, interviewId)).toBe(true);
    expect(await unpublishInterviewReport(testDb.db, interviewId)).toBe(false);
    expect(await findPublishedInterviewReport(testDb.db, BILL_KEY)).toBeNull();
    // 書きかけの版は残る。
    expect(
      (await findInterviewReportForAdmin(testDb.db, interviewId))?.publishStatus
    ).toBe("draft");

    await recordAuditLog(
      testDb.db,
      interviewReportAuditEntry(
        ACTOR,
        { id: interviewId, billLabel: "第1号 見本の条例案" },
        "interview_report_published"
      )
    );
    const json = JSON.stringify(await testDb.db.select().from(auditLogs));
    expect(json).toContain("第1号 見本の条例案 の AI インタビューのレポート");
    for (const marker of [INCLUDED_A, OUTPUT.overview, "作り直したまとめ"]) {
      expect(json).not.toContain(marker);
    }
  });
});
