import {
  assemblySessions,
  billInterviews,
  bills,
  interviewReportRuns,
  interviewReports,
} from "@schema";
import { and, desc, eq, gte, lt, sql } from "void/db";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  InterviewReportContent,
  InterviewReportStats,
} from "../../shared/types/interview-report-values.ts";

/*
 * AI に集計レポートを作らせた実行の記録（interview_report_runs）と、できたレポートの保存。
 * 管理画面と Workflow だけが使う。公開ページからは読まない。
 * 形と考え方は、質問の要約の実行（question-summaries/server/repositories/question-summary-run-repository.ts）と同じ。
 * 回答の本文は、ここに残さない（材料は回答の番号と数・文字数だけ）。
 */

export type InterviewReportRun = typeof interviewReportRuns.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isRunning = eq(interviewReportRuns.status, "running");

/** 実行の結果として残す、使った量・費用・時間。 */
export type InterviewReportRunMetrics = {
  usage: AiUsage | null;
  durationMs: number | null;
  estimatedCostMicroUsd: number | null;
};

function metricsColumns(metrics: InterviewReportRunMetrics) {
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

/** インタビューの、実行中の実行。なければ null。 */
export async function findRunningInterviewReportRun(
  db: Database,
  interviewId: number
): Promise<InterviewReportRun | null> {
  const [run] = await db
    .select()
    .from(interviewReportRuns)
    .where(and(eq(interviewReportRuns.interviewId, interviewId), isRunning));
  return run ?? null;
}

/**
 * 実行を始めたことを記録する。材料は回答の番号と数・文字数だけ（本文は入れない）。
 * そのインタビューに実行中の実行があれば、記録せずに null を返す。記録した実行の ID を返す。
 */
export async function startInterviewReportRun(
  db: Database,
  input: {
    interviewId: number;
    workflowInstanceId: string;
    modelId: string;
    actor: { id: string; name: string };
    responseIds: number[];
    materialLength: number;
  }
): Promise<number | null> {
  try {
    const [row] = await db
      .insert(interviewReportRuns)
      .values({
        interviewId: input.interviewId,
        workflowInstanceId: input.workflowInstanceId,
        modelId: input.modelId,
        actorUserId: input.actor.id,
        actorName: input.actor.name,
        responseIds: input.responseIds,
        responseCount: input.responseIds.length,
        materialLength: input.materialLength,
      })
      .returning({ id: interviewReportRuns.id });
    return row.id;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return null;
    }
    throw error;
  }
}

/**
 * 指定した時刻より前に始まって、まだ実行中の実行を、失敗にする（止まったとみなす）。
 * 直した件数を返す。
 */
export async function failStalledInterviewReportRuns(
  db: Database,
  input: { interviewId: number; startedBefore: string }
): Promise<number> {
  const updated = await db
    .update(interviewReportRuns)
    .set({
      status: "failed",
      finishedAt: NOW,
      errorMessage: "長く終わらなかったため、止まったとみなした",
    })
    .where(
      and(
        eq(interviewReportRuns.interviewId, input.interviewId),
        isRunning,
        lt(interviewReportRuns.startedAt, input.startedBefore)
      )
    )
    .returning({ id: interviewReportRuns.id });
  return updated.length;
}

/** Workflow が読む、実行の記録。なければ null。 */
export async function findInterviewReportRunByInstance(
  db: Database,
  workflowInstanceId: string
): Promise<InterviewReportRun | null> {
  const [run] = await db
    .select()
    .from(interviewReportRuns)
    .where(eq(interviewReportRuns.workflowInstanceId, workflowInstanceId));
  return run ?? null;
}

/**
 * レポートができたことを記録する。レポートの書きかけの版を置き換え（なければ作り）、実行を
 * 完了にする（1回の batch で）。実行中でなければ何もせず false を返す。
 * 公開した版は変えない（公開し直すまで、公開ページは前のまま）。
 * 実際に材料にした回答の番号と数を、実行の記録にも書き直す（起動のあとで「含めない」に
 * 変わった回答は材料にしないため）。
 */
export async function saveInterviewReportRunSucceeded(
  db: Database,
  input: {
    workflowInstanceId: string;
    content: InterviewReportContent;
    stats: InterviewReportStats;
    responseIds: number[];
    materialLength: number;
    metrics: InterviewReportRunMetrics;
  }
): Promise<boolean> {
  const run = await findInterviewReportRunByInstance(
    db,
    input.workflowInstanceId
  );
  if (!run || run.status !== "running") {
    return false;
  }
  await db.batch([
    db
      .insert(interviewReports)
      .values({
        interviewId: run.interviewId,
        content: input.content,
        stats: input.stats,
        materialResponseIds: input.responseIds,
        generatedAt: NOW,
        modelId: run.modelId,
      })
      .onConflictDoUpdate({
        target: interviewReports.interviewId,
        set: {
          content: input.content,
          stats: input.stats,
          materialResponseIds: input.responseIds,
          generatedAt: NOW,
          modelId: run.modelId,
          editedByName: null,
          revision: sql`${interviewReports.revision} + 1`,
          updatedAt: NOW,
        },
      }),
    db
      .update(interviewReportRuns)
      .set({
        status: "succeeded",
        finishedAt: NOW,
        responseIds: input.responseIds,
        responseCount: input.responseIds.length,
        materialLength: input.materialLength,
        ...metricsColumns(input.metrics),
      })
      .where(and(eq(interviewReportRuns.id, run.id), isRunning)),
  ]);
  return true;
}

/**
 * 失敗を記録する。実行中の記録だけを変える。
 * errorMessage には、こちらで決めた文とエラーの種類だけを入れる（回答やモデルの本文を入れない）。
 */
export async function saveInterviewReportRunFailed(
  db: Database,
  workflowInstanceId: string,
  input: { errorMessage: string; metrics?: InterviewReportRunMetrics }
): Promise<void> {
  await db
    .update(interviewReportRuns)
    .set({
      status: "failed",
      finishedAt: NOW,
      errorMessage: input.errorMessage,
      ...(input.metrics ? metricsColumns(input.metrics) : {}),
    })
    .where(
      and(
        eq(interviewReportRuns.workflowInstanceId, workflowInstanceId),
        isRunning
      )
    );
}

/** まだ実行中の記録（状態を Workflow に確かめ直すのに使う）。 */
export async function findUnfinishedInterviewReportRuns(
  db: Database,
  limit = 5
): Promise<InterviewReportRun[]> {
  return db
    .select()
    .from(interviewReportRuns)
    .where(isRunning)
    .orderBy(desc(interviewReportRuns.startedAt))
    .limit(limit);
}

/** インタビューの実行の記録を、新しい順に返す。 */
export async function findInterviewReportRunsForInterview(
  db: Database,
  interviewId: number,
  limit = 10
): Promise<InterviewReportRun[]> {
  return db
    .select()
    .from(interviewReportRuns)
    .where(eq(interviewReportRuns.interviewId, interviewId))
    .orderBy(desc(interviewReportRuns.startedAt), desc(interviewReportRuns.id))
    .limit(limit);
}

export type InterviewReportRunWithTarget = InterviewReportRun & {
  bill: {
    id: number;
    numberSeries: (typeof bills.$inferSelect)["numberSeries"];
    number: number;
    title: string;
  };
  session: {
    kind: (typeof assemblySessions.$inferSelect)["kind"];
    year: number;
    month: number;
  };
};

/** すべてのレポートの実行の記録を、新しい順に返す（AI の使用量の画面）。 */
export async function findRecentInterviewReportRuns(
  db: Database,
  limit = 50
): Promise<InterviewReportRunWithTarget[]> {
  const rows = await db
    .select({
      run: interviewReportRuns,
      bill: {
        id: bills.id,
        numberSeries: bills.numberSeries,
        number: bills.number,
        title: bills.title,
      },
      session: {
        kind: assemblySessions.kind,
        year: assemblySessions.year,
        month: assemblySessions.month,
      },
    })
    .from(interviewReportRuns)
    .innerJoin(
      billInterviews,
      eq(billInterviews.id, interviewReportRuns.interviewId)
    )
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .orderBy(desc(interviewReportRuns.startedAt), desc(interviewReportRuns.id))
    .limit(limit);
  return rows.map((row) => ({
    ...row.run,
    bill: row.bill,
    session: row.session,
  }));
}

export type InterviewReportUsage = {
  runs: number;
  inputTokens: number;
  outputTokens: number;
  /** 単価のあるモデルの分の合計（100万分の1ドル）。 */
  estimatedCostMicroUsd: number;
};

/** 指定した時刻からあとに始まった実行の、使った量と費用の合計。 */
export async function summarizeInterviewReportUsage(
  db: Database,
  startedFrom: string
): Promise<InterviewReportUsage> {
  const [row] = await db
    .select({
      runs: sql<number>`count(*)`,
      inputTokens: sql<number>`coalesce(sum(${interviewReportRuns.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${interviewReportRuns.outputTokens}), 0)`,
      estimatedCostMicroUsd: sql<number>`coalesce(sum(${interviewReportRuns.estimatedCostMicroUsd}), 0)`,
    })
    .from(interviewReportRuns)
    .where(gte(interviewReportRuns.startedAt, startedFrom));
  return {
    runs: Number(row?.runs ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
  };
}
