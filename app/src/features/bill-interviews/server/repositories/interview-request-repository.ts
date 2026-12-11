import { interviewRequests } from "@schema";
import { and, eq, gte, sql } from "void/db";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { toDbTimestamp } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  InterviewRequestKind,
  InterviewRequestOutcome,
} from "../../shared/types/interview-values.ts";
import type { InterviewUsageCounts } from "../../shared/utils/decide-interview-intake.ts";

/*
 * AI インタビューの使った量の記録（interview_requests）。本文は持たない。
 * 回数の上限を数えるのと、管理画面に使った量と費用の目安を出すのに使う。
 */

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * 上限を判断するための数を数える。セッションの数は、ハッシュの一致で数える。
 * todayStartedFrom は、日本時間の今日の0時（DB の時刻の形）。
 */
export async function countInterviewUsage(
  db: Database,
  input: { sessionHash: string; now: Date; todayStartedFrom: string }
): Promise<InterviewUsageCounts> {
  const hourAgo = toDbTimestamp(new Date(input.now.getTime() - HOUR_MS));
  const dayAgo = toDbTimestamp(new Date(input.now.getTime() - DAY_MS));
  const minuteAgo = toDbTimestamp(new Date(input.now.getTime() - MINUTE_MS));
  const today = input.todayStartedFrom;
  // 「直近1分」が日本時間の0時をまたぐときも数えられるように、今日の0時と1分前の
  // 早い方から読み、条件ごとに数える。
  const siteFrom = today < minuteAgo ? today : minuteAgo;
  const isToday = sql`${interviewRequests.createdAt} >= ${today}`;
  const isAiCall = sql`${interviewRequests.kind} in ('question', 'summary')`;
  const isSubmit = sql`${interviewRequests.kind} = 'submit'`;
  const isLlm = sql`${interviewRequests.kind} <> 'submit'`;
  const [session, site] = await db.batch([
    db
      .select({
        lastHour: sql<number>`coalesce(sum(case when ${isAiCall} and ${interviewRequests.createdAt} >= ${hourAgo} then 1 else 0 end), 0)`,
        lastDay: sql<number>`coalesce(sum(case when ${isAiCall} then 1 else 0 end), 0)`,
        submits: sql<number>`coalesce(sum(case when ${isSubmit} then 1 else 0 end), 0)`,
      })
      .from(interviewRequests)
      .where(
        and(
          eq(interviewRequests.sessionHash, input.sessionHash),
          gte(interviewRequests.createdAt, dayAgo)
        )
      ),
    db
      .select({
        lastMinute: sql<number>`coalesce(sum(case when ${isAiCall} and ${interviewRequests.createdAt} >= ${minuteAgo} then 1 else 0 end), 0)`,
        today: sql<number>`coalesce(sum(case when ${isAiCall} and ${isToday} then 1 else 0 end), 0)`,
        submits: sql<number>`coalesce(sum(case when ${isSubmit} and ${isToday} then 1 else 0 end), 0)`,
        knownCost: sql<number>`coalesce(sum(case when ${isToday} then ${interviewRequests.estimatedCostMicroUsd} else 0 end), 0)`,
        unknownCost: sql<number>`coalesce(sum(case when ${isLlm} and ${isToday} and ${interviewRequests.estimatedCostMicroUsd} is null then 1 else 0 end), 0)`,
      })
      .from(interviewRequests)
      .where(gte(interviewRequests.createdAt, siteFrom)),
  ]);
  return {
    sessionLastHour: Number(session[0]?.lastHour ?? 0),
    sessionLastDay: Number(session[0]?.lastDay ?? 0),
    sessionSubmitsLastDay: Number(session[0]?.submits ?? 0),
    siteLastMinute: Number(site[0]?.lastMinute ?? 0),
    siteToday: Number(site[0]?.today ?? 0),
    siteTodaySubmits: Number(site[0]?.submits ?? 0),
    siteTodayKnownCostMicroUsd: Number(site[0]?.knownCost ?? 0),
    siteTodayUnknownCostCount: Number(site[0]?.unknownCost ?? 0),
  };
}

export type InterviewRequestStart = {
  interviewId: number | null;
  kind: InterviewRequestKind;
  sessionHash: string | null;
  /** LLM を呼ばないもの（submit）は null。 */
  modelId: string | null;
  now: Date;
};

/** 呼び出しを始めた記録を足す。行の ID を返す。 */
export async function insertInterviewRequest(
  db: Database,
  input: InterviewRequestStart
): Promise<number> {
  const [row] = await db
    .insert(interviewRequests)
    .values({
      interviewId: input.interviewId,
      kind: input.kind,
      sessionHash: input.sessionHash,
      modelId: input.modelId,
      createdAt: toDbTimestamp(input.now),
    })
    .returning({ id: interviewRequests.id });
  return row.id;
}

/** 回答を受け付けたことを記録する（LLM は呼ばない。回数の上限を数えるため）。 */
export async function recordInterviewSubmit(
  db: Database,
  input: { interviewId: number; sessionHash: string; now: Date }
): Promise<void> {
  const at = toDbTimestamp(input.now);
  await db.insert(interviewRequests).values({
    interviewId: input.interviewId,
    kind: "submit",
    sessionHash: input.sessionHash,
    outcome: "succeeded",
    createdAt: at,
    finishedAt: at,
    durationMs: 0,
  });
}

export type InterviewRequestFinish = {
  outcome: Exclude<InterviewRequestOutcome, "running">;
  /** 失敗の種類（こちらで作る短い文）。 */
  errorKind: string | null;
  usage: AiUsage | null;
  estimatedCostMicroUsd: number | null;
  durationMs: number;
  finishedAt: Date;
};

/** 呼び出しの終わりを記録する（結果・使った量）。本文は入れない。 */
export async function finishInterviewRequest(
  db: Database,
  id: number,
  finish: InterviewRequestFinish
): Promise<void> {
  await db
    .update(interviewRequests)
    .set({
      outcome: finish.outcome,
      errorKind: finish.errorKind?.slice(0, 100) ?? null,
      finishedAt: toDbTimestamp(finish.finishedAt),
      durationMs: finish.durationMs,
      inputTokens: finish.usage?.inputTokens ?? null,
      outputTokens: finish.usage?.outputTokens ?? null,
      cacheReadTokens: finish.usage?.cacheReadTokens ?? null,
      cacheWriteTokens: finish.usage?.cacheWriteTokens ?? null,
      reasoningTokens: finish.usage?.reasoningTokens ?? null,
      estimatedCostMicroUsd: finish.estimatedCostMicroUsd,
    })
    .where(
      and(
        eq(interviewRequests.id, id),
        eq(interviewRequests.outcome, "running")
      )
    );
}

export type InterviewUsageSummary = {
  /** AI の呼び出しの数（質問・要約・確認・柱の案）。 */
  calls: number;
  failed: number;
  /** 受け付けた回答の数。 */
  submits: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostMicroUsd: number;
};

/** 管理画面に出す、ある時刻からの使った量。 */
export async function summarizeInterviewUsage(
  db: Database,
  startedFrom: string
): Promise<InterviewUsageSummary> {
  const [row] = await db
    .select({
      calls: sql<number>`coalesce(sum(case when ${interviewRequests.kind} <> 'submit' then 1 else 0 end), 0)`,
      failed: sql<number>`coalesce(sum(case when ${interviewRequests.outcome} = 'failed' then 1 else 0 end), 0)`,
      submits: sql<number>`coalesce(sum(case when ${interviewRequests.kind} = 'submit' then 1 else 0 end), 0)`,
      inputTokens: sql<number>`coalesce(sum(${interviewRequests.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${interviewRequests.outputTokens}), 0)`,
      estimatedCostMicroUsd: sql<number>`coalesce(sum(${interviewRequests.estimatedCostMicroUsd}), 0)`,
    })
    .from(interviewRequests)
    .where(gte(interviewRequests.createdAt, startedFrom));
  return {
    calls: Number(row?.calls ?? 0),
    failed: Number(row?.failed ?? 0),
    submits: Number(row?.submits ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
  };
}

/** 古い行の、セッションの値のハッシュを消す。消した行の数を返す。 */
export async function clearOldInterviewSessionHashes(
  db: Database,
  input: { createdBefore: Date; limit: number }
): Promise<number> {
  const before = toDbTimestamp(input.createdBefore);
  const updated = await db
    .update(interviewRequests)
    .set({ sessionHash: null })
    .where(
      sql`${interviewRequests.id} in (
        select old.id from interview_requests as old
        where old.session_hash is not null and old.created_at < ${before}
        order by old.created_at
        limit ${input.limit}
      )`
    )
    .returning({ id: interviewRequests.id });
  return updated.length;
}

/** 決まった日数より古い使った量の記録を消す。消した行の数を返す。 */
export async function deleteOldInterviewRequests(
  db: Database,
  input: { createdBefore: Date; limit: number }
): Promise<number> {
  const before = toDbTimestamp(input.createdBefore);
  const deleted = await db
    .delete(interviewRequests)
    .where(
      sql`${interviewRequests.id} in (
        select old.id from interview_requests as old
        where old.created_at < ${before}
        order by old.created_at
        limit ${input.limit}
      )`
    )
    .returning({ id: interviewRequests.id });
  return deleted.length;
}
