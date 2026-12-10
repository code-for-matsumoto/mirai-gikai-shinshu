import {
  aiQuestionSummaryDrafts,
  assemblySessions,
  questionSummaries,
  questionSummaryRuns,
  questionSummarySourceTexts,
} from "@schema";
import { and, desc, eq, gte, inArray, lt, ne, sql } from "void/db";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  AiQuestionSummaryItem,
  MinutesSource,
} from "../../shared/types/question-summary-values.ts";

/*
 * AI に要約を作らせた実行の記録・会議録の本文（実行の間だけ）・AI の下書き（候補）の読み書き。
 * どれも管理画面と Workflow だけが使う。公開ページからは読まない。
 * 形と考え方は、解説の下書き（ai-drafts/server/repositories/ai-draft-repository.ts）と同じ。
 */

export type QuestionSummaryRun = typeof questionSummaryRuns.$inferSelect;
export type AiQuestionSummaryDraft =
  typeof aiQuestionSummaryDrafts.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isRunning = eq(questionSummaryRuns.status, "running");

/** 実行の結果として残す、使った量・費用・時間。 */
export type QuestionSummaryRunMetrics = {
  usage: AiUsage | null;
  durationMs: number | null;
  estimatedCostMicroUsd: number | null;
};

function metricsColumns(metrics: QuestionSummaryRunMetrics) {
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
function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth += 1) {
    if (current.message.includes("UNIQUE constraint failed")) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

/** 要約の、実行中の実行。なければ null。 */
export async function findRunningQuestionSummaryRun(
  db: Database,
  summaryId: number
): Promise<QuestionSummaryRun | null> {
  const [run] = await db
    .select()
    .from(questionSummaryRuns)
    .where(and(eq(questionSummaryRuns.summaryId, summaryId), isRunning));
  return run ?? null;
}

/**
 * 実行を始めたことを記録し、会議録の本文を置く（1回の batch で）。
 * その要約に実行中の実行があれば、記録せずに false を返す。
 */
export async function startQuestionSummaryRun(
  db: Database,
  input: {
    summaryId: number;
    workflowInstanceId: string;
    modelId: string;
    actor: { id: string; name: string };
    source: MinutesSource;
    text: string;
  }
): Promise<boolean> {
  try {
    await db.batch([
      db.insert(questionSummaryRuns).values({
        summaryId: input.summaryId,
        workflowInstanceId: input.workflowInstanceId,
        modelId: input.modelId,
        actorUserId: input.actor.id,
        actorName: input.actor.name,
        source: input.source,
        sourceTextLength: input.text.length,
      }),
      db.insert(questionSummarySourceTexts).select(
        db
          .select({
            runId: questionSummaryRuns.id,
            text: sql`${input.text}`.as("text"),
            createdAt: sql`${NOW}`.as("created_at"),
          })
          .from(questionSummaryRuns)
          .where(
            eq(questionSummaryRuns.workflowInstanceId, input.workflowInstanceId)
          )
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
 * 会議録の本文も消す。直した件数を返す。
 */
export async function failStalledQuestionSummaryRuns(
  db: Database,
  input: { summaryId: number; startedBefore: string }
): Promise<number> {
  const stalled = await db
    .select({ id: questionSummaryRuns.id })
    .from(questionSummaryRuns)
    .where(
      and(
        eq(questionSummaryRuns.summaryId, input.summaryId),
        isRunning,
        lt(questionSummaryRuns.startedAt, input.startedBefore)
      )
    );
  if (stalled.length === 0) {
    return 0;
  }
  const ids = stalled.map((run) => run.id);
  await db.batch([
    db
      .update(questionSummaryRuns)
      .set({
        status: "failed",
        finishedAt: NOW,
        errorMessage: "長く終わらなかったため、止まったとみなした",
      })
      .where(and(inArray(questionSummaryRuns.id, ids), isRunning)),
    db
      .delete(questionSummarySourceTexts)
      .where(inArray(questionSummarySourceTexts.runId, ids)),
  ]);
  return ids.length;
}

/** Workflow が読む、実行の記録と会議録の本文。本文がもうなければ text は null。 */
export async function loadQuestionSummaryWork(
  db: Database,
  workflowInstanceId: string
): Promise<{ run: QuestionSummaryRun; text: string | null } | null> {
  const [row] = await db
    .select({ run: questionSummaryRuns, text: questionSummarySourceTexts.text })
    .from(questionSummaryRuns)
    .leftJoin(
      questionSummarySourceTexts,
      eq(questionSummarySourceTexts.runId, questionSummaryRuns.id)
    )
    .where(eq(questionSummaryRuns.workflowInstanceId, workflowInstanceId));
  return row ? { run: row.run, text: row.text } : null;
}

/**
 * 下書きができたことを記録する。下書きを足し、同じ要約の古い下書きを消し、実行を完了にして、
 * 会議録の本文を消す（1回の batch で）。実行中でなければ何もせず false を返す。
 * 古い下書きを消すのは、会議録からの抜き出しを長く持たないため。
 */
export async function saveQuestionSummaryRunSucceeded(
  db: Database,
  input: {
    workflowInstanceId: string;
    items: AiQuestionSummaryItem[];
    gaps: string[];
    metrics: QuestionSummaryRunMetrics;
  }
): Promise<boolean> {
  const work = await loadQuestionSummaryWork(db, input.workflowInstanceId);
  if (!work || work.run.status !== "running") {
    return false;
  }
  const { run } = work;
  await db.batch([
    db
      .delete(aiQuestionSummaryDrafts)
      .where(eq(aiQuestionSummaryDrafts.summaryId, run.summaryId)),
    db.insert(aiQuestionSummaryDrafts).values({
      runId: run.id,
      summaryId: run.summaryId,
      items: input.items,
      gaps: input.gaps,
    }),
    db
      .update(questionSummaryRuns)
      .set({
        status: "succeeded",
        finishedAt: NOW,
        ...metricsColumns(input.metrics),
      })
      .where(and(eq(questionSummaryRuns.id, run.id), isRunning)),
    db
      .delete(questionSummarySourceTexts)
      .where(eq(questionSummarySourceTexts.runId, run.id)),
  ]);
  return true;
}

/**
 * 失敗を記録し、会議録の本文を消す。実行中の記録だけを変える。
 * errorMessage には、こちらで決めた文とエラーの種類だけを入れる（本文を入れない）。
 */
export async function saveQuestionSummaryRunFailed(
  db: Database,
  workflowInstanceId: string,
  input: { errorMessage: string; metrics?: QuestionSummaryRunMetrics }
): Promise<void> {
  const run = db
    .select({ id: questionSummaryRuns.id })
    .from(questionSummaryRuns)
    .where(eq(questionSummaryRuns.workflowInstanceId, workflowInstanceId));
  await db.batch([
    db
      .update(questionSummaryRuns)
      .set({
        status: "failed",
        finishedAt: NOW,
        errorMessage: input.errorMessage,
        ...(input.metrics ? metricsColumns(input.metrics) : {}),
      })
      .where(
        and(
          eq(questionSummaryRuns.workflowInstanceId, workflowInstanceId),
          isRunning
        )
      ),
    db
      .delete(questionSummarySourceTexts)
      .where(sql`${questionSummarySourceTexts.runId} in ${run}`),
  ]);
}

/** 終わった実行の会議録の本文を消す（消し損ねたものの片づけ）。消した件数を返す。 */
export async function deleteFinishedQuestionSummarySourceTexts(
  db: Database
): Promise<number> {
  const finished = db
    .select({ id: questionSummaryRuns.id })
    .from(questionSummaryRuns)
    .where(ne(questionSummaryRuns.status, "running"));
  const deleted = await db
    .delete(questionSummarySourceTexts)
    .where(sql`${questionSummarySourceTexts.runId} in ${finished}`)
    .returning({ runId: questionSummarySourceTexts.runId });
  return deleted.length;
}

/**
 * 指定した時刻より前に作った AI の下書き（会議録からの抜き出しを含む）を消す。
 * 消した件数を返す。実行の記録（本文を含まない）は残す。
 */
export async function deleteOldAiQuestionSummaryDrafts(
  db: Database,
  createdBefore: string,
  limit = 1000
): Promise<number> {
  const old = db
    .select({ id: aiQuestionSummaryDrafts.id })
    .from(aiQuestionSummaryDrafts)
    .where(lt(aiQuestionSummaryDrafts.createdAt, createdBefore))
    .limit(limit);
  const deleted = await db
    .delete(aiQuestionSummaryDrafts)
    .where(sql`${aiQuestionSummaryDrafts.id} in ${old}`)
    .returning({ id: aiQuestionSummaryDrafts.id });
  return deleted.length;
}

/** まだ実行中の記録（状態を Workflow に確かめ直すのに使う）。 */
export async function findUnfinishedQuestionSummaryRuns(
  db: Database,
  limit = 5
): Promise<QuestionSummaryRun[]> {
  return db
    .select()
    .from(questionSummaryRuns)
    .where(isRunning)
    .orderBy(desc(questionSummaryRuns.startedAt))
    .limit(limit);
}

/** 要約の実行の記録を、新しい順に返す。 */
export async function findQuestionSummaryRunsForSummary(
  db: Database,
  summaryId: number,
  limit = 10
): Promise<QuestionSummaryRun[]> {
  return db
    .select()
    .from(questionSummaryRuns)
    .where(eq(questionSummaryRuns.summaryId, summaryId))
    .orderBy(desc(questionSummaryRuns.startedAt), desc(questionSummaryRuns.id))
    .limit(limit);
}

export type QuestionSummaryRunWithTarget = QuestionSummaryRun & {
  target: {
    summaryId: number;
    kind: QuestionKind;
    speakerName: string;
    session: { kind: AssemblySessionKind; year: number; month: number };
  };
};

/** すべての要約の実行の記録を、新しい順に返す（AI の使用量の画面）。 */
export async function findRecentQuestionSummaryRuns(
  db: Database,
  limit = 50
): Promise<QuestionSummaryRunWithTarget[]> {
  const rows = await db
    .select({
      run: questionSummaryRuns,
      summary: {
        id: questionSummaries.id,
        kind: questionSummaries.kind,
        speakerName: questionSummaries.speakerName,
      },
      session: {
        kind: assemblySessions.kind,
        year: assemblySessions.year,
        month: assemblySessions.month,
      },
    })
    .from(questionSummaryRuns)
    .innerJoin(
      questionSummaries,
      eq(questionSummaryRuns.summaryId, questionSummaries.id)
    )
    .innerJoin(
      assemblySessions,
      eq(questionSummaries.sessionId, assemblySessions.id)
    )
    .orderBy(desc(questionSummaryRuns.startedAt), desc(questionSummaryRuns.id))
    .limit(limit);
  return rows.map((row) => ({
    ...row.run,
    target: {
      summaryId: row.summary.id,
      kind: row.summary.kind,
      speakerName: row.summary.speakerName,
      session: row.session,
    },
  }));
}

export type QuestionSummaryUsage = {
  runs: number;
  inputTokens: number;
  outputTokens: number;
  /** 単価のあるモデルの分の合計（100万分の1ドル）。 */
  estimatedCostMicroUsd: number;
};

/** 指定した時刻からあとに始まった実行の、使った量と費用の合計。 */
export async function summarizeQuestionSummaryUsage(
  db: Database,
  startedFrom: string
): Promise<QuestionSummaryUsage> {
  const [row] = await db
    .select({
      runs: sql<number>`count(*)`,
      inputTokens: sql<number>`coalesce(sum(${questionSummaryRuns.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${questionSummaryRuns.outputTokens}), 0)`,
      estimatedCostMicroUsd: sql<number>`coalesce(sum(${questionSummaryRuns.estimatedCostMicroUsd}), 0)`,
    })
    .from(questionSummaryRuns)
    .where(gte(questionSummaryRuns.startedAt, startedFrom));
  return {
    runs: Number(row?.runs ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
  };
}

export type AiQuestionSummaryDraftWithRun = AiQuestionSummaryDraft & {
  run: Pick<
    QuestionSummaryRun,
    "id" | "modelId" | "actorName" | "startedAt" | "source"
  >;
};

function draftWithRunColumns() {
  return {
    draft: aiQuestionSummaryDrafts,
    run: {
      id: questionSummaryRuns.id,
      modelId: questionSummaryRuns.modelId,
      actorName: questionSummaryRuns.actorName,
      startedAt: questionSummaryRuns.startedAt,
      source: questionSummaryRuns.source,
    },
  };
}

/** 要約の、いちばん新しい AI の下書き。なければ null。 */
export async function findLatestAiQuestionSummaryDraft(
  db: Database,
  summaryId: number
): Promise<AiQuestionSummaryDraftWithRun | null> {
  const [row] = await db
    .select(draftWithRunColumns())
    .from(aiQuestionSummaryDrafts)
    .innerJoin(
      questionSummaryRuns,
      eq(aiQuestionSummaryDrafts.runId, questionSummaryRuns.id)
    )
    .where(eq(aiQuestionSummaryDrafts.summaryId, summaryId))
    .orderBy(desc(aiQuestionSummaryDrafts.runId))
    .limit(1);
  return row ? { ...row.draft, run: row.run } : null;
}

/** 取り込む AI の下書き。要約が合わなければ null。 */
export async function findAiQuestionSummaryDraft(
  db: Database,
  input: { draftId: number; summaryId: number }
): Promise<AiQuestionSummaryDraftWithRun | null> {
  const [row] = await db
    .select(draftWithRunColumns())
    .from(aiQuestionSummaryDrafts)
    .innerJoin(
      questionSummaryRuns,
      eq(aiQuestionSummaryDrafts.runId, questionSummaryRuns.id)
    )
    .where(
      and(
        eq(aiQuestionSummaryDrafts.id, input.draftId),
        eq(aiQuestionSummaryDrafts.summaryId, input.summaryId)
      )
    );
  return row ? { ...row.draft, run: row.run } : null;
}

/** AI の下書きを、要約に取り込んだことを記録する。 */
export async function markAiQuestionSummaryDraftImported(
  db: Database,
  draftId: number,
  actorName: string
): Promise<void> {
  await db
    .update(aiQuestionSummaryDrafts)
    .set({ importedAt: NOW, importedByName: actorName })
    .where(eq(aiQuestionSummaryDrafts.id, draftId));
}
