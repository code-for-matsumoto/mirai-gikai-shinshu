import { aiDraftSourceTexts } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  findExplanationForAdmin,
  replaceExplanationDraft,
  saveExplanationDraft,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import {
  type Bill,
  createBill,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { DraftOutput } from "../../shared/utils/draft-output.ts";
import type {
  DraftGeneration,
  ExplanationDraftGenerator,
} from "../explanation-draft-generator.ts";
import {
  findAiDraftRunsForBill,
  findLatestAiExplanationDraft,
  findRecentAiDraftRuns,
  findRunningAiDraftRun,
  loadAiDraftWork,
  summarizeAiDraftUsage,
} from "../repositories/ai-draft-repository.ts";
import {
  reconcileAiDraftRuns,
  startExplanationDraft,
} from "./ai-draft-runs.ts";
import { runExplanationDraft } from "./run-explanation-draft.ts";

// AI の下書きの、起動・実行・保存・取り込みを、実物の D1 で確かめる。
// LLM は呼ばない（generator を差し替える）。出典の本文は、テストのために書いた架空の文。

const SOURCE_URL = "https://example.com/bills.html";
const ACTOR = { id: "admin-1", name: "書く人" };
const SOURCE_TEXT = "架空の手数料を、1件300円から400円に改める。";
const SOURCES = [
  {
    source: {
      title: "架空の議案説明要旨",
      publisher: "長野県",
      url: "https://example.com/youshi.html",
      pageUrl: null,
      checkedOn: "2026-12-01",
    },
    text: SOURCE_TEXT,
  },
];
const USAGE = {
  inputTokens: 10_000,
  outputTokens: 5_000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 1_000,
};

function level(headline: string) {
  return {
    headline,
    summary: "架空の手数料を変える条例案です。",
    body: "## 何が変わるか\n\n1件400円になります。",
    claims: [
      {
        statement: "1件400円になります",
        sourceNumbers: [1],
        excerpt: "1件300円から400円に改める",
      },
    ],
    gaps: [],
  };
}

const GOOD_OUTPUT: DraftOutput = {
  standard: level("手数料が400円に"),
  detailed: level("手数料を400円にする条例案"),
};

/** 決まった結果を返す generator。受け取ったプロンプトを残す。 */
function fakeGenerator(result: DraftGeneration) {
  const prompts: string[] = [];
  const generator: ExplanationDraftGenerator = {
    modelId: "claude-sonnet-5-5",
    generate: async (prompt) => {
      prompts.push(prompt.prompt);
      return result;
    },
  };
  return { generator, prompts };
}

describe("AI の下書き（起動・実行・取り込み）", () => {
  let testDb: TestDb;
  let billNumber = 0;
  let instanceNumber = 0;

  async function addBill(): Promise<Bill> {
    billNumber += 1;
    return createBill(testDb.db, {
      sessionId: 1,
      numberSeries: "governor",
      number: billNumber,
      title: `架空の条例案${billNumber}`,
      submitter: "governor",
      sourceUrl: SOURCE_URL,
    });
  }

  async function start(billId: number, now = new Date()) {
    instanceNumber += 1;
    const id = `instance-${instanceNumber}`;
    const created: string[] = [];
    const result = await startExplanationDraft(
      testDb.db,
      { billId, actor: ACTOR, sources: SOURCES },
      {
        create: async (input) => {
          created.push(input.id);
        },
        newId: () => id,
        now,
      }
    );
    return { id, result, created };
  }

  async function sourceTextCount(): Promise<number> {
    const rows = await testDb.db.select().from(aiDraftSourceTexts);
    return rows.length;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE_URL,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("起動すると、実行中の記録と出典の本文を置き、Workflow には ID だけを渡す", async () => {
    const bill = await addBill();
    const { id, result, created } = await start(bill.id);
    expect(result).toEqual({ ok: true, workflowInstanceId: id });
    expect(created).toEqual([id]);
    const work = await loadAiDraftWork(testDb.db, id);
    expect(work?.run).toMatchObject({
      status: "running",
      modelId: "claude-sonnet-5-5",
      actorName: "書く人",
      sources: [SOURCES[0].source],
      sourceTextLength: SOURCE_TEXT.length,
    });
    expect(work?.texts).toEqual([SOURCE_TEXT]);
  });

  it("同じ議案に実行中のものがあれば、起動しない", async () => {
    const bill = await addBill();
    await start(bill.id);
    const second = await start(bill.id);
    expect(second.result).toEqual({ ok: false, reason: "running" });
    expect(second.created).toEqual([]);
    // 別の議案は起動できる。
    const other = await addBill();
    expect((await start(other.id)).result.ok).toBe(true);
  });

  it("長く終わらない実行は止まったとみなし、次を起動できる", async () => {
    const bill = await addBill();
    const first = await start(bill.id, new Date("2026-12-01T00:00:00Z"));
    // 記録の始まりは DB の今の時刻なので、ずっとあとの時刻で起動する。
    const later = await start(bill.id, new Date("2099-01-01T00:00:00Z"));
    expect(later.result.ok).toBe(true);
    const old = await loadAiDraftWork(testDb.db, first.id);
    expect(old?.run.status).toBe("failed");
    expect(old?.texts).toBeNull();
  });

  it("Workflow を起動できなければ、失敗を記録して本文を消す", async () => {
    const bill = await addBill();
    const result = await startExplanationDraft(
      testDb.db,
      { billId: bill.id, actor: ACTOR, sources: SOURCES },
      {
        create: async () => {
          throw new TypeError("起動できない");
        },
        newId: () => "instance-start-failed",
      }
    );
    expect(result).toEqual({ ok: false, reason: "start_failed" });
    const work = await loadAiDraftWork(testDb.db, "instance-start-failed");
    expect(work?.run.status).toBe("failed");
    expect(work?.run.errorMessage).toBe(
      "下書きを作る処理を起動できなかった（TypeError）"
    );
    expect(work?.texts).toBeNull();
  });

  it("下書きができたら、候補として保存し、使った量を記録し、本文を消す。解説は変えない", async () => {
    const bill = await addBill();
    const { id } = await start(bill.id);
    const before = await sourceTextCount();
    const { generator, prompts } = fakeGenerator({
      ok: true,
      output: GOOD_OUTPUT,
      usage: USAGE,
    });
    let time = 1_000;
    const summary = await runExplanationDraft(testDb.db, id, generator, () => {
      time += 2_500;
      return time;
    });
    expect(summary).toEqual({
      status: "succeeded",
      inputTokens: 10_000,
      outputTokens: 5_000,
    });
    // 議案の情報と出典がプロンプトに入る。
    expect(prompts[0]).toContain(`件名: ${bill.title}`);
    expect(prompts[0]).toContain(SOURCE_TEXT);

    const [run] = await findAiDraftRunsForBill(testDb.db, bill.id);
    expect(run).toMatchObject({
      status: "succeeded",
      durationMs: 2_500,
      inputTokens: 10_000,
      outputTokens: 5_000,
      reasoningTokens: 1_000,
      // 入力 $2・出力 $10（100万トークンあたり）。
      estimatedCostMicroUsd: 20_000 + 50_000,
      errorMessage: null,
    });
    expect(run.finishedAt).not.toBeNull();
    expect(await sourceTextCount()).toBe(before - 1);

    const draft = await findLatestAiExplanationDraft(
      testDb.db,
      bill.id,
      "standard"
    );
    expect(draft).toMatchObject({
      headline: "手数料が400円に",
      importedAt: null,
      run: { actorName: "書く人", sources: [SOURCES[0].source] },
    });
    expect(draft?.claims[0].excerptFound).toBe(true);
    expect(
      await findLatestAiExplanationDraft(testDb.db, bill.id, "detailed")
    ).toMatchObject({ headline: "手数料を400円にする条例案" });
    // 解説の書きかけの版は作らない（管理者が取り込むまで）。
    expect(
      await findExplanationForAdmin(testDb.db, bill.id, "standard")
    ).toBeNull();

    // もう一度動いても（やり直し）、二重に作らない。
    const again = fakeGenerator({
      ok: true,
      output: GOOD_OUTPUT,
      usage: USAGE,
    });
    expect(
      (await runExplanationDraft(testDb.db, id, again.generator)).status
    ).toBe("skipped");
    expect(again.prompts).toEqual([]);
  });

  it("呼び出しに失敗したら、失敗の文と使った量を記録する", async () => {
    const bill = await addBill();
    const { id } = await start(bill.id);
    const { generator } = fakeGenerator({
      ok: false,
      reason: "出力が決まった形になっていなかった",
      usage: USAGE,
    });
    const summary = await runExplanationDraft(testDb.db, id, generator);
    expect(summary.status).toBe("failed");
    const work = await loadAiDraftWork(testDb.db, id);
    expect(work?.run).toMatchObject({
      status: "failed",
      errorMessage: "出力が決まった形になっていなかった",
      inputTokens: 10_000,
      estimatedCostMicroUsd: 70_000,
    });
    expect(work?.texts).toBeNull();
    expect(await findRunningAiDraftRun(testDb.db, bill.id)).toBeNull();
  });

  it("返ってきたものが検査を通らなければ、失敗にする（問題の文に本文は入れない）", async () => {
    const bill = await addBill();
    const { id } = await start(bill.id);
    const { generator } = fakeGenerator({
      ok: true,
      output: { ...GOOD_OUTPUT, standard: level("") },
      usage: USAGE,
    });
    await runExplanationDraft(testDb.db, id, generator);
    const work = await loadAiDraftWork(testDb.db, id);
    expect(work?.run.errorMessage).toBe(
      "出力の検査で問題が見つかった（「ふつう」の見出しが空だった）"
    );
    expect(
      await findLatestAiExplanationDraft(testDb.db, bill.id, "standard")
    ).toBeNull();
  });

  it("Workflow が記録の前に止まっていたら、管理画面を開いたときに失敗にする", async () => {
    const bill = await addBill();
    const { id } = await start(bill.id);
    await reconcileAiDraftRuns(testDb.db, async (instanceId) =>
      instanceId === id
        ? {
            status: "errored",
            error: { message: "本文が入っているかもしれない文" },
          }
        : { status: "running" }
    );
    const work = await loadAiDraftWork(testDb.db, id);
    expect(work?.run.status).toBe("failed");
    // Workflow のエラーの文言は残さない。
    expect(work?.run.errorMessage).toBe("処理が途中で止まった");
    expect(work?.texts).toBeNull();
  });

  it("使った量の合計と、すべての議案の実行の記録を返す", async () => {
    const summary = await summarizeAiDraftUsage(
      testDb.db,
      "2000-01-01T00:00:00Z"
    );
    expect(summary.runs).toBeGreaterThan(0);
    expect(summary.estimatedCostMicroUsd).toBeGreaterThanOrEqual(140_000);
    const recent = await findRecentAiDraftRuns(testDb.db, 100);
    expect(recent.length).toBe(summary.runs);
    expect(recent[0].bill.title).toMatch(/^架空の条例案/);
  });

  it("取り込むときは、見ていた版数と同じときだけ書きかけの版を置き換える", async () => {
    const bill = await addBill();
    const version = {
      headline: "AI の見出し",
      summary: "要約。",
      body: "本文。",
      origin: "ai_draft" as const,
      sources: [SOURCES[0].source],
    };
    // まだ解説がない（版数 0）なら作る。
    expect(
      await replaceExplanationDraft(testDb.db, {
        billId: bill.id,
        level: "standard",
        version,
        checkedRevision: 0,
      })
    ).toBe(true);
    // ほかの人が保存して版数が進んだら、古い版数では置き換えない。
    await saveExplanationDraft(testDb.db, bill.id, "standard", {
      ...version,
      headline: "人が直した見出し",
      origin: "human",
    });
    expect(
      await replaceExplanationDraft(testDb.db, {
        billId: bill.id,
        level: "standard",
        version,
        checkedRevision: 1,
      })
    ).toBe(false);
    expect(
      (await findExplanationForAdmin(testDb.db, bill.id, "standard"))?.headline
    ).toBe("人が直した見出し");
    // 0 のまま送っても、すでにあれば作らない。
    expect(
      await replaceExplanationDraft(testDb.db, {
        billId: bill.id,
        level: "standard",
        version,
        checkedRevision: 0,
      })
    ).toBe(false);
    expect(
      await replaceExplanationDraft(testDb.db, {
        billId: bill.id,
        level: "standard",
        version,
        checkedRevision: 2,
      })
    ).toBe(true);
    expect(
      await findExplanationForAdmin(testDb.db, bill.id, "standard")
    ).toMatchObject({
      headline: "AI の見出し",
      origin: "ai_draft",
      revision: 3,
    });
  });
});
