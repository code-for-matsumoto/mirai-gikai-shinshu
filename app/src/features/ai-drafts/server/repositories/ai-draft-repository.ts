import {
  aiDraftBatchSourceTexts,
  aiDraftRuns,
  aiDraftSourceTexts,
  aiExplanationDrafts,
  bills,
} from "@schema";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
} from "void/db";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import type { Database } from "#src/lib/database.ts";
import type { AiDraftSource } from "../../shared/types/ai-draft-values.ts";
import type { CheckedLevelDraft } from "../../shared/utils/draft-output.ts";

/*
 * AI による解説の下書きの、実行の記録・出典の本文（実行の間だけ）・下書き（候補）の読み書き。
 * どれも管理画面と Workflow だけが使う。公開ページからは読まない。
 */

export type AiDraftRun = typeof aiDraftRuns.$inferSelect;
export type AiExplanationDraft = typeof aiExplanationDrafts.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isRunning = eq(aiDraftRuns.status, "running");

/** 実行の結果として残す、使った量・費用・時間。 */
export type AiDraftRunMetrics = {
  usage: AiUsage | null;
  durationMs: number | null;
  estimatedCostMicroUsd: number | null;
};

export function metricsColumns(metrics: AiDraftRunMetrics) {
  return {
    durationMs: metrics.durationMs,
    inputTokens: metrics.usage?.inputTokens ?? null,
    outputTokens: metrics.usage?.outputTokens ?? null,
    cacheReadTokens: metrics.usage?.cacheReadTokens ?? null,
    cacheWriteTokens: metrics.usage?.cacheWriteTokens ?? null,
    reasoningTokens: metrics.usage?.reasoningTokens ?? null,
    estimatedCostMicroUsd: metrics.estimatedCostMicroUsd,
  };
}

/** D1 の一意の制約に反したときのエラーか（エラーの原因をたどって見る）。 */
export function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current.message.includes("UNIQUE constraint failed")) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

/** 議案の、実行中の実行。なければ null。 */
export async function findRunningAiDraftRun(
  db: Database,
  billId: number
): Promise<AiDraftRun | null> {
  const [run] = await db
    .select()
    .from(aiDraftRuns)
    .where(and(eq(aiDraftRuns.billId, billId), isRunning));
  return run ?? null;
}

/**
 * 実行を始めたことを記録し、出典の本文を置く（1回の batch で）。
 * その議案に実行中の実行があれば、記録せずに false を返す（一意の索引で、同時に
 * 押されたときも1つだけになる）。
 */
export async function startAiDraftRun(
  db: Database,
  input: {
    billId: number;
    workflowInstanceId: string;
    modelId: string;
    actor: { id: string; name: string };
    sources: { source: AiDraftSource; text: string }[];
  }
): Promise<boolean> {
  const texts = input.sources.map((item) => item.text);
  try {
    await db.batch([
      db.insert(aiDraftRuns).values({
        billId: input.billId,
        workflowInstanceId: input.workflowInstanceId,
        modelId: input.modelId,
        actorUserId: input.actor.id,
        actorName: input.actor.name,
        sources: input.sources.map((item) => item.source),
        sourceTextLength: texts.reduce((sum, text) => sum + text.length, 0),
      }),
      db.insert(aiDraftSourceTexts).select(
        db
          .select({
            runId: aiDraftRuns.id,
            texts: sql`${JSON.stringify(texts)}`.as("texts"),
            createdAt: sql`${NOW}`.as("created_at"),
          })
          .from(aiDraftRuns)
          .where(eq(aiDraftRuns.workflowInstanceId, input.workflowInstanceId))
      ),
    ]);
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return false;
    }
    throw error;
  }
}

/**
 * 指定した時刻より前に始まって、まだ実行中の実行を、失敗にする（止まったとみなす）。
 * 出典の本文も消す。直した件数を返す。
 */
export async function failStalledAiDraftRuns(
  db: Database,
  input: { billId: number; startedBefore: string }
): Promise<number> {
  const stalled = await db
    .select({ id: aiDraftRuns.id })
    .from(aiDraftRuns)
    .where(
      and(
        eq(aiDraftRuns.billId, input.billId),
        isRunning,
        lt(aiDraftRuns.startedAt, input.startedBefore)
      )
    );
  if (stalled.length === 0) {
    return 0;
  }
  const ids = stalled.map((run) => run.id);
  await db.batch([
    db
      .update(aiDraftRuns)
      .set({
        status: "failed",
        finishedAt: NOW,
        errorMessage: "長く終わらなかったため、止まったとみなした",
      })
      .where(and(inArray(aiDraftRuns.id, ids), isRunning)),
    db.delete(aiDraftSourceTexts).where(inArray(aiDraftSourceTexts.runId, ids)),
  ]);
  return ids.length;
}

/**
 * Workflow が読む、実行の記録と出典の本文。本文がもうなければ texts は null。
 * まとめての実行の1件（batch_id がある）は、まとめての実行に置いた資料の本文を読む。
 */
export async function loadAiDraftWork(
  db: Database,
  workflowInstanceId: string
): Promise<{ run: AiDraftRun; texts: string[] | null } | null> {
  const [row] = await db
    .select({
      run: aiDraftRuns,
      texts: aiDraftSourceTexts.texts,
      batchTexts: aiDraftBatchSourceTexts.texts,
    })
    .from(aiDraftRuns)
    .leftJoin(aiDraftSourceTexts, eq(aiDraftSourceTexts.runId, aiDraftRuns.id))
    .leftJoin(
      aiDraftBatchSourceTexts,
      eq(aiDraftBatchSourceTexts.batchId, aiDraftRuns.batchId)
    )
    .where(eq(aiDraftRuns.workflowInstanceId, workflowInstanceId));
  if (!row) {
    return null;
  }
  const texts = row.run.batchId === null ? row.texts : row.batchTexts;
  return { run: row.run, texts: texts ?? null };
}

/** 実行の記録を、Workflow のインスタンスの ID で探す。 */
export async function findAiDraftRunByInstance(
  db: Database,
  workflowInstanceId: string
): Promise<AiDraftRun | null> {
  const [run] = await db
    .select()
    .from(aiDraftRuns)
    .where(eq(aiDraftRuns.workflowInstanceId, workflowInstanceId));
  return run ?? null;
}

/** 1回の実行でできた下書き（詳しさごと）。 */
export async function findAiExplanationDraftsForRun(
  db: Database,
  runId: number
): Promise<AiExplanationDraft[]> {
  return db
    .select()
    .from(aiExplanationDrafts)
    .where(eq(aiExplanationDrafts.runId, runId));
}

/**
 * 下書きができたことを記録する。下書き（詳しさごと）を足し、実行を完了にして、
 * 出典の本文を消す（1回の batch で）。実行中でなければ何もせず false を返す。
 */
export async function saveAiDraftSucceeded(
  db: Database,
  input: {
    workflowInstanceId: string;
    drafts: Record<ExplanationLevel, CheckedLevelDraft>;
    metrics: AiDraftRunMetrics;
  }
): Promise<boolean> {
  const work = await loadAiDraftWork(db, input.workflowInstanceId);
  if (!work || work.run.status !== "running") {
    return false;
  }
  const { run } = work;
  const rows = Object.entries(input.drafts).map(([level, draft]) => ({
    runId: run.id,
    billId: run.billId,
    level: level as ExplanationLevel,
    ...draft,
  }));
  await db.batch([
    db.insert(aiExplanationDrafts).values(rows),
    db
      .update(aiDraftRuns)
      .set({
        status: "succeeded",
        finishedAt: NOW,
        ...metricsColumns(input.metrics),
      })
      .where(and(eq(aiDraftRuns.id, run.id), isRunning)),
    db.delete(aiDraftSourceTexts).where(eq(aiDraftSourceTexts.runId, run.id)),
  ]);
  return true;
}

/**
 * 失敗を記録し、出典の本文を消す。実行中の記録だけを変える。
 * errorMessage には、こちらで決めた文とエラーの種類だけを入れる（本文を入れない）。
 */
export async function saveAiDraftFailed(
  db: Database,
  workflowInstanceId: string,
  input: { errorMessage: string; metrics?: AiDraftRunMetrics }
): Promise<void> {
  const run = db
    .select({ id: aiDraftRuns.id })
    .from(aiDraftRuns)
    .where(eq(aiDraftRuns.workflowInstanceId, workflowInstanceId));
  await db.batch([
    db
      .update(aiDraftRuns)
      .set({
        status: "failed",
        finishedAt: NOW,
        errorMessage: input.errorMessage,
        ...(input.metrics ? metricsColumns(input.metrics) : {}),
      })
      .where(
        and(eq(aiDraftRuns.workflowInstanceId, workflowInstanceId), isRunning)
      ),
    db
      .delete(aiDraftSourceTexts)
      .where(sql`${aiDraftSourceTexts.runId} in ${run}`),
  ]);
}

/**
 * 終わった実行の出典の本文を消す（実行の終わりに消し損ねたものの片づけ）。
 * 実行中のものは消さない。消した件数を返す。
 */
export async function deleteFinishedAiDraftSourceTexts(
  db: Database
): Promise<number> {
  const finished = db
    .select({ id: aiDraftRuns.id })
    .from(aiDraftRuns)
    .where(ne(aiDraftRuns.status, "running"));
  const deleted = await db
    .delete(aiDraftSourceTexts)
    .where(sql`${aiDraftSourceTexts.runId} in ${finished}`)
    .returning({ runId: aiDraftSourceTexts.runId });
  return deleted.length;
}

/**
 * まだ実行中の記録（状態を Workflow に確かめ直すのに使う）。まとめての実行の1件は、
 * Workflow のインスタンスではないので含めない（まとめての実行の側で確かめる）。
 */
export async function findUnfinishedAiDraftRuns(
  db: Database,
  limit = 5
): Promise<AiDraftRun[]> {
  return db
    .select()
    .from(aiDraftRuns)
    .where(and(isRunning, isNull(aiDraftRuns.batchId)))
    .orderBy(desc(aiDraftRuns.startedAt))
    .limit(limit);
}

/** 議案の実行の記録を、新しい順に返す。 */
export async function findAiDraftRunsForBill(
  db: Database,
  billId: number,
  limit = 10
): Promise<AiDraftRun[]> {
  return db
    .select()
    .from(aiDraftRuns)
    .where(eq(aiDraftRuns.billId, billId))
    .orderBy(desc(aiDraftRuns.startedAt), desc(aiDraftRuns.id))
    .limit(limit);
}

export type AiDraftRunWithBill = AiDraftRun & {
  bill: Pick<
    typeof bills.$inferSelect,
    "id" | "numberSeries" | "number" | "title"
  >;
};

/** すべての議案の実行の記録を、新しい順に返す（使用量の画面）。 */
export async function findRecentAiDraftRuns(
  db: Database,
  limit = 50
): Promise<AiDraftRunWithBill[]> {
  const rows = await db
    .select({
      run: aiDraftRuns,
      bill: {
        id: bills.id,
        numberSeries: bills.numberSeries,
        number: bills.number,
        title: bills.title,
      },
    })
    .from(aiDraftRuns)
    .innerJoin(bills, eq(aiDraftRuns.billId, bills.id))
    .orderBy(desc(aiDraftRuns.startedAt), desc(aiDraftRuns.id))
    .limit(limit);
  return rows.map((row) => ({ ...row.run, bill: row.bill }));
}

export type AiDraftUsageSummary = {
  runs: number;
  inputTokens: number;
  outputTokens: number;
  /** 単価のあるモデルの分の合計（100万分の1ドル）。 */
  estimatedCostMicroUsd: number;
};

/** 指定した時刻からあとに始まった実行の、使った量と費用の合計。 */
export async function summarizeAiDraftUsage(
  db: Database,
  startedFrom: string
): Promise<AiDraftUsageSummary> {
  const [row] = await db
    .select({
      runs: sql<number>`count(*)`,
      inputTokens: sql<number>`coalesce(sum(${aiDraftRuns.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${aiDraftRuns.outputTokens}), 0)`,
      estimatedCostMicroUsd: sql<number>`coalesce(sum(${aiDraftRuns.estimatedCostMicroUsd}), 0)`,
    })
    .from(aiDraftRuns)
    .where(gte(aiDraftRuns.startedAt, startedFrom));
  return {
    runs: Number(row?.runs ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
  };
}

export type AiExplanationDraftWithRun = AiExplanationDraft & {
  run: Pick<
    AiDraftRun,
    "id" | "modelId" | "actorName" | "startedAt" | "finishedAt" | "sources"
  >;
};

function draftWithRunColumns() {
  return {
    draft: aiExplanationDrafts,
    run: {
      id: aiDraftRuns.id,
      modelId: aiDraftRuns.modelId,
      actorName: aiDraftRuns.actorName,
      startedAt: aiDraftRuns.startedAt,
      finishedAt: aiDraftRuns.finishedAt,
      sources: aiDraftRuns.sources,
    },
  };
}

/** 議案の、ある詳しさの、いちばん新しい AI の下書き。なければ null。 */
export async function findLatestAiExplanationDraft(
  db: Database,
  billId: number,
  level: ExplanationLevel
): Promise<AiExplanationDraftWithRun | null> {
  const [row] = await db
    .select(draftWithRunColumns())
    .from(aiExplanationDrafts)
    .innerJoin(aiDraftRuns, eq(aiExplanationDrafts.runId, aiDraftRuns.id))
    .where(
      and(
        eq(aiExplanationDrafts.billId, billId),
        eq(aiExplanationDrafts.level, level)
      )
    )
    .orderBy(desc(aiExplanationDrafts.runId))
    .limit(1);
  return row ? { ...row.draft, run: row.run } : null;
}

/** 取り込む AI の下書き。議案と詳しさが合わなければ null。 */
export async function findAiExplanationDraft(
  db: Database,
  input: { draftId: number; billId: number; level: ExplanationLevel }
): Promise<AiExplanationDraftWithRun | null> {
  const [row] = await db
    .select(draftWithRunColumns())
    .from(aiExplanationDrafts)
    .innerJoin(aiDraftRuns, eq(aiExplanationDrafts.runId, aiDraftRuns.id))
    .where(
      and(
        eq(aiExplanationDrafts.id, input.draftId),
        eq(aiExplanationDrafts.billId, input.billId),
        eq(aiExplanationDrafts.level, input.level)
      )
    );
  return row ? { ...row.draft, run: row.run } : null;
}

/** AI の下書きを、解説に取り込んだことを記録する。 */
export async function markAiExplanationDraftImported(
  db: Database,
  draftId: number,
  actorName: string
): Promise<void> {
  await db
    .update(aiExplanationDrafts)
    .set({ importedAt: NOW, importedByName: actorName })
    .where(eq(aiExplanationDrafts.id, draftId));
}

/**
 * 最近の、下書きができた実行の費用の目安（新しい順）。まとめての実行の前に、1件あたりの
 * 費用の目安を出すのに使う。費用の記録のないものは除く。
 */
export async function findRecentAiDraftCosts(
  db: Database,
  limit: number
): Promise<number[]> {
  const rows = await db
    .select({ cost: aiDraftRuns.estimatedCostMicroUsd })
    .from(aiDraftRuns)
    .where(
      and(
        eq(aiDraftRuns.status, "succeeded"),
        isNotNull(aiDraftRuns.estimatedCostMicroUsd)
      )
    )
    .orderBy(desc(aiDraftRuns.startedAt), desc(aiDraftRuns.id))
    .limit(limit);
  return rows.map((row) => row.cost ?? 0);
}
