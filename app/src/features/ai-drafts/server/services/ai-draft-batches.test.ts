import {
  aiDraftBatches,
  aiDraftBatchSourceTexts,
  aiDraftRuns,
  aiDraftSourceTexts,
} from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  findPublishedExplanations,
  saveExplanationDraft,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import {
  type Bill,
  createBill,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { DraftPrompt } from "../../shared/utils/build-draft-prompt.ts";
import type { DraftOutput } from "../../shared/utils/draft-output.ts";
import type {
  DraftGeneration,
  ExplanationDraftGenerator,
} from "../explanation-draft-generator.ts";
import {
  findAiDraftBatch,
  findAiDraftBatchCandidates,
  findAiDraftBatchItems,
  findPendingAiDraftBatchBillIds,
  finishAiDraftBatch,
} from "../repositories/ai-draft-batch-repository.ts";
import {
  findLatestAiExplanationDraft,
  findUnfinishedAiDraftRuns,
  summarizeAiDraftUsage,
} from "../repositories/ai-draft-repository.ts";
import {
  reconcileAiDraftBatches,
  runAiDraftBatchItem,
  startExplanationDraftBatch,
  stopExplanationDraftBatch,
} from "./ai-draft-batches.ts";
import {
  reconcileAiDraftRuns,
  startExplanationDraft,
} from "./ai-draft-runs.ts";

// 会期の議案の下書きをまとめて作らせる流れを、実物の D1 で確かめる。
// LLM は呼ばない（generator を差し替える）。資料の本文は、テストのために書いた架空の文。

const SOURCE_URL = "https://example.com/bills.html";
const ACTOR = { id: "admin-1", name: "まとめる人" };
const MATERIAL =
  "架空の条例案の概要。架空の手数料条例の一部を改正し、1件300円を400円にする。問い合わせは架空課（電話 000-0000-0000）。";
const SOURCES = [
  {
    source: {
      title: "架空の提出予定条例案の概要",
      publisher: "長野県",
      url: "https://example.com/gaiyo.pdf",
      pageUrl: "https://example.com/bukaigi.html",
      checkedOn: "2026-11-20",
    },
    text: MATERIAL,
  },
  {
    source: {
      title: "架空の知事議案説明要旨",
      publisher: "長野県",
      url: "https://example.com/yoshi.html",
      pageUrl: null,
      checkedOn: "2026-11-26",
    },
    text: "架空の説明。事件案3件を提出した。",
  },
];
const USAGE = {
  inputTokens: 20_000,
  outputTokens: 4_000,
  cacheReadTokens: 15_000,
  cacheWriteTokens: 0,
  reasoningTokens: 1_000,
};

function level(headline: string, fromMaterial: boolean) {
  return {
    headline,
    summary: "架空の議案です。",
    body: "## 何が変わるか\n\n架空の本文です。",
    claims: fromMaterial
      ? [
          {
            statement: "1件400円になります",
            sourceNumbers: [1],
            excerpt: "1件300円を400円にする",
          },
        ]
      : [
          {
            statement: "知事が出した議案です",
            sourceNumbers: [0],
            excerpt: "知事提出議案",
          },
        ],
    gaps: fromMaterial
      ? []
      : ["資料に、この議案についての記述が見つからなかった"],
  };
}

function output(fromMaterial: boolean): DraftOutput {
  return {
    standard: level("架空の見出し", fromMaterial),
    detailed: level("架空の見出し（くわしく）", fromMaterial),
  };
}

/**
 * 議案ごとに決まった結果を返す generator。件名に「失敗」があれば失敗、「（資料）」があれば
 * 資料に基づく下書き、ほかは議案の情報だけの下書きを返す。受け取ったプロンプトを残す。
 */
function fakeGenerator() {
  const prompts: DraftPrompt[] = [];
  const generator: ExplanationDraftGenerator = {
    modelId: "claude-sonnet-5-5",
    generate: async (prompt): Promise<DraftGeneration> => {
      prompts.push(prompt);
      if (prompt.prompt.includes("失敗")) {
        return {
          ok: false,
          reason: "LLM の呼び出しに失敗した（Error）",
          usage: null,
        };
      }
      return {
        ok: true,
        output: output(prompt.prompt.includes("（資料）")),
        usage: USAGE,
      };
    },
  };
  return { generator, prompts };
}

describe("AI の下書きをまとめて作らせる", () => {
  let testDb: TestDb;
  let sessionNumber = 0;
  let instanceNumber = 0;

  async function addSession(): Promise<number> {
    sessionNumber += 1;
    const session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2000 + sessionNumber,
      month: 11,
      openedOn: null,
      closedOn: null,
      sourceUrl: SOURCE_URL,
    });
    return session.id;
  }

  async function addBill(
    sessionId: number,
    number: number,
    title: string
  ): Promise<Bill> {
    return createBill(testDb.db, {
      sessionId,
      numberSeries: "governor",
      number,
      title,
      submitter: "governor",
      sourceUrl: SOURCE_URL,
    });
  }

  async function start(
    sessionId: number,
    billIds: number[],
    options: { costLimitMicroUsd?: number; now?: Date } = {}
  ) {
    instanceNumber += 1;
    const id = `batch-instance-${instanceNumber}`;
    const created: { id: string; batchId: number }[] = [];
    const result = await startExplanationDraftBatch(
      testDb.db,
      { sessionId, billIds, actor: ACTOR, sources: SOURCES },
      {
        create: async (input) => {
          created.push(input);
        },
        newId: () => id,
        ...options,
      }
    );
    return { id, result, created };
  }

  /** Workflow と同じ順に、議案を1件ずつ処理して終える。 */
  async function runAll(
    batchId: number,
    generator: ExplanationDraftGenerator,
    between?: (index: number) => Promise<void>
  ) {
    const billIds = await findPendingAiDraftBatchBillIds(testDb.db, batchId);
    const outcomes = [];
    for (const [index, billId] of billIds.entries()) {
      await between?.(index);
      const outcome = await runAiDraftBatchItem(
        testDb.db,
        { batchId, billId },
        generator
      );
      outcomes.push(outcome);
      if (outcome.stop) {
        break;
      }
    }
    await finishAiDraftBatch(testDb.db, batchId, { status: "succeeded" });
    return outcomes;
  }

  async function batchTextCount(batchId: number): Promise<number> {
    const rows = await testDb.db
      .select()
      .from(aiDraftBatchSourceTexts)
      .where(eq(aiDraftBatchSourceTexts.batchId, batchId));
    return rows.length;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("起動すると、記録・資料の本文・対象の議案（番号の順）を置き、Workflow には ID だけを渡す", async () => {
    const sessionId = await addSession();
    const second = await addBill(sessionId, 2, "架空の議案2");
    const first = await addBill(sessionId, 1, "架空の議案1");
    const { id, result, created } = await start(sessionId, [
      second.id,
      first.id,
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(created).toEqual([{ id, batchId: result.batchId }]);
    const batch = await findAiDraftBatch(testDb.db, result.batchId);
    expect(batch).toMatchObject({
      status: "running",
      sessionId,
      targetCount: 2,
      actorName: "まとめる人",
      sources: SOURCES.map((item) => item.source),
      costLimitMicroUsd: 5_000_000,
    });
    // 記録には本文を入れない（本文は別の表に、実行の間だけ）。
    expect(JSON.stringify(batch)).not.toContain("架空の条例案の概要");
    const [texts] = await testDb.db
      .select()
      .from(aiDraftBatchSourceTexts)
      .where(eq(aiDraftBatchSourceTexts.batchId, result.batchId));
    expect(texts.texts).toEqual(SOURCES.map((item) => item.text));
    expect(
      await findPendingAiDraftBatchBillIds(testDb.db, result.batchId)
    ).toEqual([first.id, second.id]);
    await finishAiDraftBatch(testDb.db, result.batchId, {
      status: "succeeded",
    });
  });

  it("1回に選べる上限の40件でも、D1 の値の数の上限を超えずに起動できる", async () => {
    const sessionId = await addSession();
    const bills = [];
    for (let number = 1; number <= 40; number += 1) {
      bills.push(await addBill(sessionId, number, `架空の議案${number}`));
    }
    const { result } = await start(
      sessionId,
      bills.map((bill) => bill.id)
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      await findPendingAiDraftBatchBillIds(testDb.db, result.batchId)
    ).toHaveLength(40);
    await finishAiDraftBatch(testDb.db, result.batchId, {
      status: "succeeded",
    });
  });

  it("会期にない議案を選んでいたら起動しない。同じ会期に実行中のものがあれば起動しない", async () => {
    const sessionId = await addSession();
    const otherSessionId = await addSession();
    const bill = await addBill(sessionId, 1, "架空の議案");
    const other = await addBill(otherSessionId, 1, "別の会期の議案");
    const wrong = await start(sessionId, [bill.id, other.id]);
    expect(wrong.result).toEqual({ ok: false, reason: "invalid_targets" });
    expect(wrong.created).toEqual([]);

    const first = await start(sessionId, [bill.id]);
    expect(first.result.ok).toBe(true);
    const second = await start(sessionId, [bill.id]);
    expect(second.result).toEqual({ ok: false, reason: "running" });
    expect(second.created).toEqual([]);
    // 別の会期は起動できる。
    expect((await start(otherSessionId, [other.id])).result.ok).toBe(true);
  });

  it("Workflow を起動できなければ、失敗を記録して本文を消す", async () => {
    const sessionId = await addSession();
    const bill = await addBill(sessionId, 1, "架空の議案");
    const result = await startExplanationDraftBatch(
      testDb.db,
      { sessionId, billIds: [bill.id], actor: ACTOR, sources: SOURCES },
      {
        create: async () => {
          throw new TypeError("起動できない");
        },
        newId: () => "batch-start-failed",
      }
    );
    expect(result).toEqual({ ok: false, reason: "start_failed" });
    const running = await findAiDraftBatchCandidates(testDb.db, sessionId);
    expect(running[0].hasRunningDraft).toBe(false);
    const batches = await testDb.db
      .select()
      .from(aiDraftBatches)
      .where(eq(aiDraftBatches.workflowInstanceId, "batch-start-failed"));
    expect(batches[0]).toMatchObject({
      status: "failed",
      errorMessage: "まとめて作る処理を起動できなかった（TypeError）",
    });
    const texts = await testDb.db
      .select()
      .from(aiDraftBatchSourceTexts)
      .where(eq(aiDraftBatchSourceTexts.batchId, batches[0].id));
    expect(texts).toEqual([]);
  });

  it("全件を順に作り、1件が失敗しても次へ進む。資料に記述あり／なしを残し、終わったら本文を消す", async () => {
    const sessionId = await addSession();
    const withMaterial = await addBill(
      sessionId,
      1,
      "架空の手数料条例（資料）"
    );
    const failing = await addBill(sessionId, 2, "架空の議案（失敗）");
    const withoutMaterial = await addBill(sessionId, 3, "架空の契約の議案");
    const { result } = await start(sessionId, [
      withMaterial.id,
      failing.id,
      withoutMaterial.id,
    ]);
    if (!result.ok) throw new Error("起動できなかった");
    const { generator, prompts } = fakeGenerator();
    const outcomes = await runAll(result.batchId, generator);
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "succeeded",
      "failed",
      "succeeded",
    ]);

    // 資料（会期の全体）は、議案ごとに同じものを前に置き、議案の情報は後ろに置く。
    expect(prompts).toHaveLength(3);
    for (const prompt of prompts) {
      expect(prompt.sharedPrompt).toContain("架空の条例案の概要");
      expect(prompt.sharedPrompt).toBe(prompts[0].sharedPrompt);
      expect(prompt.instructions).toContain("会期の資料をまとめて渡すとき");
      expect(prompt.prompt).not.toContain("架空の条例案の概要");
    }
    expect(prompts[0].prompt).toContain("架空の手数料条例（資料）");

    const batch = await findAiDraftBatch(testDb.db, result.batchId);
    expect(batch).toMatchObject({
      status: "succeeded",
      succeededCount: 2,
      failedCount: 1,
      skippedCount: 0,
      inputTokens: 40_000,
      outputTokens: 8_000,
      cacheReadTokens: 30_000,
    });
    expect(batch?.estimatedCostMicroUsd).toBeGreaterThan(0);
    expect(await batchTextCount(result.batchId)).toBe(0);

    const items = await findAiDraftBatchItems(testDb.db, result.batchId);
    expect(
      items.map((item) => [item.bill.title, item.status, item.materialCoverage])
    ).toEqual([
      ["架空の手数料条例（資料）", "succeeded", "found"],
      ["架空の議案（失敗）", "failed", null],
      ["架空の契約の議案", "succeeded", "none"],
    ]);
    expect(items[1].run).toMatchObject({
      status: "failed",
      errorMessage: "LLM の呼び出しに失敗した（Error）",
    });

    // 議案ごとの実行は ai_draft_runs に残り、今月の量にもそのまま入る。
    const runs = await testDb.db
      .select()
      .from(aiDraftRuns)
      .where(eq(aiDraftRuns.batchId, result.batchId));
    expect(runs).toHaveLength(3);
    expect(JSON.stringify(runs)).not.toContain("架空の条例案の概要");
    expect(JSON.stringify(batch)).not.toContain("架空の条例案の概要");
    const usage = await summarizeAiDraftUsage(
      testDb.db,
      "2000-01-01T00:00:00Z"
    );
    expect(usage.runs).toBeGreaterThanOrEqual(3);

    // 下書きは候補として残るだけで、公開ページ用の読み出しには出ない。
    const draft = await findLatestAiExplanationDraft(
      testDb.db,
      withMaterial.id,
      "standard"
    );
    expect(draft?.headline).toBe("架空の見出し");
    expect(draft?.claims[0].excerptFound).toBe(true);
    expect(await findPublishedExplanations(testDb.db, withMaterial.id)).toEqual(
      []
    );
    // 下書きができた議案は、次の既定の対象から外れる（失敗した議案は残る）。
    const candidates = await findAiDraftBatchCandidates(testDb.db, sessionId);
    expect(
      candidates.map((candidate) => [candidate.id, candidate.hasAiDraft])
    ).toEqual([
      [withMaterial.id, true],
      [failing.id, false],
      [withoutMaterial.id, true],
    ]);
  });

  it("費用の目安が上限に達したら、残りを作らずに「止めた」にする", async () => {
    const sessionId = await addSession();
    const bills = [
      await addBill(sessionId, 1, "架空の議案1"),
      await addBill(sessionId, 2, "架空の議案2"),
      await addBill(sessionId, 3, "架空の議案3"),
    ];
    const { result } = await start(
      sessionId,
      bills.map((bill) => bill.id),
      { costLimitMicroUsd: 1 }
    );
    if (!result.ok) throw new Error("起動できなかった");
    const { generator, prompts } = fakeGenerator();
    const outcomes = await runAll(result.batchId, generator);
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "succeeded",
      "stopped",
    ]);
    expect(prompts).toHaveLength(1);
    const batch = await findAiDraftBatch(testDb.db, result.batchId);
    expect(batch).toMatchObject({
      status: "stopped",
      stopReason: "cost_limit",
      succeededCount: 1,
    });
    expect(await batchTextCount(result.batchId)).toBe(0);
    const items = await findAiDraftBatchItems(testDb.db, result.batchId);
    expect(items.map((item) => item.status)).toEqual([
      "succeeded",
      "pending",
      "pending",
    ]);
  });

  it("「止める」を押すと、次の議案から止まる", async () => {
    const sessionId = await addSession();
    const bills = [
      await addBill(sessionId, 1, "架空の議案1"),
      await addBill(sessionId, 2, "架空の議案2"),
    ];
    const { result } = await start(
      sessionId,
      bills.map((bill) => bill.id)
    );
    if (!result.ok) throw new Error("起動できなかった");
    const { generator, prompts } = fakeGenerator();
    const outcomes = await runAll(result.batchId, generator, async (index) => {
      if (index === 1) {
        expect(
          await stopExplanationDraftBatch(testDb.db, {
            batchId: result.batchId,
            actorName: "止める人",
          })
        ).toBe(true);
        // 2回押しても、記録は1回だけ。
        expect(
          await stopExplanationDraftBatch(testDb.db, {
            batchId: result.batchId,
            actorName: "止める人",
          })
        ).toBe(false);
      }
    });
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "succeeded",
      "stopped",
    ]);
    expect(prompts).toHaveLength(1);
    expect(await findAiDraftBatch(testDb.db, result.batchId)).toMatchObject({
      status: "stopped",
      stopReason: "requested",
      stopRequestedByName: "止める人",
    });
    expect(await batchTextCount(result.batchId)).toBe(0);
    // 終わったあとは止められない。
    expect(
      await stopExplanationDraftBatch(testDb.db, {
        batchId: result.batchId,
        actorName: "止める人",
      })
    ).toBe(false);
  });

  it("その議案をほかで作っている最中なら飛ばし、1議案ずつの実行はそのまま残す", async () => {
    const sessionId = await addSession();
    const busy = await addBill(sessionId, 1, "架空の議案1");
    const free = await addBill(sessionId, 2, "架空の議案2");
    const single = await startExplanationDraft(
      testDb.db,
      {
        billId: busy.id,
        actor: ACTOR,
        sources: [SOURCES[0]],
      },
      { create: async () => {}, newId: () => "single-busy" }
    );
    expect(single.ok).toBe(true);
    const { result } = await start(sessionId, [busy.id, free.id]);
    if (!result.ok) throw new Error("起動できなかった");
    const { generator, prompts } = fakeGenerator();
    const outcomes = await runAll(result.batchId, generator);
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "skipped",
      "succeeded",
    ]);
    expect(prompts).toHaveLength(1);
    const items = await findAiDraftBatchItems(testDb.db, result.batchId);
    expect(items[0]).toMatchObject({
      status: "skipped",
      note: "この議案の下書きを、ほかで作っている最中だった",
    });
    // 1議案ずつの実行の本文は、まとめての実行が終わっても消えない（実行中のため）。
    const singleTexts = await testDb.db.select().from(aiDraftSourceTexts);
    expect(singleTexts.length).toBeGreaterThan(0);
  });

  it("前の試みが途中で止まった議案は、もう一度は呼ばずに失敗にする", async () => {
    const sessionId = await addSession();
    const bill = await addBill(sessionId, 1, "架空の議案");
    const { result } = await start(sessionId, [bill.id]);
    if (!result.ok) throw new Error("起動できなかった");
    // 1回目: LLM を呼んでいる途中で止まったことにする（呼んだが、保存の前に止まった）。
    const stalled: ExplanationDraftGenerator = {
      modelId: "claude-sonnet-5-5",
      generate: () => new Promise(() => {}),
    };
    void runAiDraftBatchItem(
      testDb.db,
      { batchId: result.batchId, billId: bill.id },
      stalled
    );
    // 作成中になるのを待つ。
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const items = await findAiDraftBatchItems(testDb.db, result.batchId);
      if (items[0].status === "running") break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const { generator, prompts } = fakeGenerator();
    const outcome = await runAiDraftBatchItem(
      testDb.db,
      { batchId: result.batchId, billId: bill.id },
      generator
    );
    expect(outcome.status).toBe("failed");
    expect(prompts).toHaveLength(0);
    const items = await findAiDraftBatchItems(testDb.db, result.batchId);
    expect(items[0].status).toBe("failed");
    expect(items[0].run?.status).toBe("failed");
    await finishAiDraftBatch(testDb.db, result.batchId, {
      status: "succeeded",
    });
  });

  it("確かめ直し: 議案ごとの実行は Workflow に問い合わせず、まとめての実行は終わっていれば失敗にして本文を消す", async () => {
    const sessionId = await addSession();
    const bill = await addBill(sessionId, 1, "架空の議案");
    const { id, result } = await start(sessionId, [bill.id]);
    if (!result.ok) throw new Error("起動できなかった");
    const batch = await findAiDraftBatch(testDb.db, result.batchId);
    if (!batch) throw new Error("記録がない");
    // 議案ごとの実行を作成中にしておく（LLM を待っている間）。
    void runAiDraftBatchItem(
      testDb.db,
      { batchId: result.batchId, billId: bill.id },
      { modelId: "claude-sonnet-5-5", generate: () => new Promise(() => {}) }
    );
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const items = await findAiDraftBatchItems(testDb.db, result.batchId);
      if (items[0].status === "running") break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const asked: string[] = [];
    await reconcileAiDraftRuns(testDb.db, async (instanceId) => {
      asked.push(instanceId);
      return null;
    });
    expect(asked.every((instanceId) => !instanceId.startsWith(id))).toBe(true);
    expect(
      (await findUnfinishedAiDraftRuns(testDb.db, 100)).some(
        (run) => run.batchId === result.batchId
      )
    ).toBe(false);

    // Workflow がまだ動いていれば、そのまま。
    await reconcileAiDraftBatches(testDb.db, async () => ({
      status: "running",
    }));
    expect((await findAiDraftBatch(testDb.db, result.batchId))?.status).toBe(
      "running"
    );
    // Workflow が失敗で終わっていれば、失敗にして、作成中の議案と本文も片づける。
    await reconcileAiDraftBatches(testDb.db, async (instanceId) =>
      instanceId === id
        ? {
            status: "errored",
            error: { message: "本文を含むかもしれない文言" },
          }
        : { status: "running" }
    );
    const finished = await findAiDraftBatch(testDb.db, result.batchId);
    expect(finished).toMatchObject({
      status: "failed",
      errorMessage: "処理が途中で止まった",
    });
    const items = await findAiDraftBatchItems(testDb.db, result.batchId);
    expect(items[0].status).toBe("failed");
    expect(items[0].run?.status).toBe("failed");
    const texts = await testDb.db
      .select()
      .from(aiDraftBatchSourceTexts)
      .where(eq(aiDraftBatchSourceTexts.batchId, result.batchId));
    expect(texts).toEqual([]);
  });

  it("長く進んでいないまとめての実行は止まったとみなし、同じ会期で次を起動できる", async () => {
    const sessionId = await addSession();
    const bill = await addBill(sessionId, 1, "架空の議案");
    const first = await start(sessionId, [bill.id]);
    expect(first.result.ok).toBe(true);
    // 記録の進んだ時刻は DB の今の時刻なので、ずっとあとの時刻で起動する。
    const later = await start(sessionId, [bill.id], {
      now: new Date("2099-01-01T00:00:00Z"),
    });
    expect(later.result.ok).toBe(true);
    if (!first.result.ok) return;
    expect(
      await findAiDraftBatch(testDb.db, first.result.batchId)
    ).toMatchObject({
      status: "failed",
      errorMessage: "長く進まなかったため、止まったとみなした",
    });
  });

  it("解説がある議案・下書きがある議案に印を付ける", async () => {
    const sessionId = await addSession();
    const written = await addBill(sessionId, 1, "架空の議案（解説あり）");
    const empty = await addBill(sessionId, 2, "架空の議案（なにもなし）");
    await saveExplanationDraft(testDb.db, written.id, "standard", {
      headline: "人が書いた見出し",
      summary: "人が書いた要約。",
      body: "人が書いた本文。",
      origin: "human",
      sources: [],
    });
    const candidates = await findAiDraftBatchCandidates(testDb.db, sessionId);
    expect(
      candidates.map((candidate) => [candidate.id, candidate.hasExplanation])
    ).toEqual([
      [written.id, true],
      [empty.id, false],
    ]);
  });
});
