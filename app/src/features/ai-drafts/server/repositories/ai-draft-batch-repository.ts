import {
  aiDraftBatches,
  aiDraftBatchItems,
  aiDraftBatchSourceTexts,
  aiDraftRuns,
  assemblySessions,
  bills,
} from "@schema";
import { type AnyColumn, and, asc, desc, eq, lt, ne, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type {
  AiDraftBatchItemStatus,
  AiDraftBatchStopReason,
  AiDraftMaterialCoverage,
} from "../../shared/types/ai-draft-batch-values.ts";
import type { AiDraftSource } from "../../shared/types/ai-draft-values.ts";
import {
  type AiDraftBatchCandidate,
  sortBatchCandidates,
} from "../../shared/utils/ai-draft-batch-plan.ts";
import {
  type AiDraftRunMetrics,
  isUniqueViolation,
} from "./ai-draft-repository.ts";

/*
 * 会期の議案の解説の下書きを、AI にまとめて作らせる実行の読み書き。
 * 実行の記録（ai_draft_batches）・貼った資料の本文（実行の間だけ）・対象の議案（1件ずつ）。
 * どれも管理画面と Workflow だけが使う。公開ページからは読まない。
 * 議案ごとの実行と下書きは、1議案ずつのときと同じ ai_draft_runs・ai_explanation_drafts に入る。
 */

export type AiDraftBatch = typeof aiDraftBatches.$inferSelect;
export type AiDraftBatchItem = typeof aiDraftBatchItems.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isRunning = eq(aiDraftBatches.status, "running");
/**
 * D1 の1つの文に置けるパラメータは100まで。対象の議案の1行は、渡す3つに、
 * 状態の既定値（"pending"）も値として加わって4つになるので、20行ずつにする。
 */
const ITEMS_PER_STATEMENT = 20;

/**
 * 会期の議案と、まとめての実行の対象を選ぶための印（解説がある・AI の下書きがある・作っている
 * 最中）。番号の順に返す。下書きの議案も返す（管理画面用）。
 */
export async function findAiDraftBatchCandidates(
  db: Database,
  sessionId: number
): Promise<AiDraftBatchCandidate[]> {
  // 選ぶ列の中の副問い合わせでは、列の名前に表の名前が付かない（"id" が副問い合わせの
  // 表の id と取り違えられる）ので、議案の id は表の名前つきで書く。
  const billId = sql.raw(`"bills"."id"`);
  const rows = await db
    .select({
      id: bills.id,
      numberSeries: bills.numberSeries,
      number: bills.number,
      title: bills.title,
      hasExplanation: sql<number>`exists (select 1 from "bill_explanations" where "bill_explanations"."bill_id" = ${billId})`,
      hasAiDraft: sql<number>`exists (select 1 from "ai_explanation_drafts" where "ai_explanation_drafts"."bill_id" = ${billId})`,
      hasRunningDraft: sql<number>`exists (select 1 from "ai_draft_runs" where "ai_draft_runs"."bill_id" = ${billId} and "ai_draft_runs"."status" = 'running')`,
    })
    .from(bills)
    .where(eq(bills.sessionId, sessionId));
  return sortBatchCandidates(
    rows.map((row) => ({
      ...row,
      hasExplanation: Boolean(row.hasExplanation),
      hasAiDraft: Boolean(row.hasAiDraft),
      hasRunningDraft: Boolean(row.hasRunningDraft),
    }))
  );
}

export type CreateAiDraftBatchInput = {
  sessionId: number;
  workflowInstanceId: string;
  modelId: string;
  actor: { id: string; name: string };
  sources: { source: AiDraftSource; text: string }[];
  /** 作る順に並べた議案の ID。 */
  billIds: number[];
  costLimitMicroUsd: number;
};

/**
 * まとめての実行を始めたことを記録し、資料の本文と対象の議案を置く。
 * その会期に実行中のまとめての実行があれば、記録せずに null を返す（一意の索引で、
 * 同時に押されたときも1つだけになる）。
 */
export async function createAiDraftBatch(
  db: Database,
  input: CreateAiDraftBatchInput
): Promise<AiDraftBatch | null> {
  const texts = input.sources.map((item) => item.text);
  let batch: AiDraftBatch;
  try {
    [batch] = await db
      .insert(aiDraftBatches)
      .values({
        sessionId: input.sessionId,
        workflowInstanceId: input.workflowInstanceId,
        modelId: input.modelId,
        actorUserId: input.actor.id,
        actorName: input.actor.name,
        sources: input.sources.map((item) => item.source),
        sourceTextLength: texts.reduce((sum, text) => sum + text.length, 0),
        targetCount: input.billIds.length,
        costLimitMicroUsd: input.costLimitMicroUsd,
      })
      .returning();
  } catch (error) {
    if (isUniqueViolation(error)) {
      return null;
    }
    throw error;
  }
  const itemRows = input.billIds.map((billId, position) => ({
    batchId: batch.id,
    billId,
    position,
  }));
  const itemInserts = [];
  for (let start = 0; start < itemRows.length; start += ITEMS_PER_STATEMENT) {
    itemInserts.push(
      db
        .insert(aiDraftBatchItems)
        .values(itemRows.slice(start, start + ITEMS_PER_STATEMENT))
    );
  }
  try {
    await db.batch([
      db.insert(aiDraftBatchSourceTexts).values({ batchId: batch.id, texts }),
      ...itemInserts,
    ]);
  } catch (error) {
    // 本文か議案を置けなければ、記録ごと消す（実行中のまま残さない）。
    await db.delete(aiDraftBatches).where(eq(aiDraftBatches.id, batch.id));
    throw error;
  }
  return batch;
}

export async function findAiDraftBatch(
  db: Database,
  batchId: number
): Promise<AiDraftBatch | null> {
  const [batch] = await db
    .select()
    .from(aiDraftBatches)
    .where(eq(aiDraftBatches.id, batchId));
  return batch ?? null;
}

/** 会期の、実行中のまとめての実行。なければ null。 */
export async function findRunningAiDraftBatchForSession(
  db: Database,
  sessionId: number
): Promise<AiDraftBatch | null> {
  const [batch] = await db
    .select()
    .from(aiDraftBatches)
    .where(and(eq(aiDraftBatches.sessionId, sessionId), isRunning));
  return batch ?? null;
}

/** まだ作っていない議案の ID を、作る順に返す（Workflow の最初のステップ）。 */
export async function findPendingAiDraftBatchBillIds(
  db: Database,
  batchId: number
): Promise<number[]> {
  const rows = await db
    .select({ billId: aiDraftBatchItems.billId })
    .from(aiDraftBatchItems)
    .where(
      and(
        eq(aiDraftBatchItems.batchId, batchId),
        eq(aiDraftBatchItems.status, "pending")
      )
    )
    .orderBy(asc(aiDraftBatchItems.position));
  return rows.map((row) => row.billId);
}

export async function findAiDraftBatchItem(
  db: Database,
  input: { batchId: number; billId: number }
): Promise<AiDraftBatchItem | null> {
  const [item] = await db
    .select()
    .from(aiDraftBatchItems)
    .where(
      and(
        eq(aiDraftBatchItems.batchId, input.batchId),
        eq(aiDraftBatchItems.billId, input.billId)
      )
    );
  return item ?? null;
}

/** まとめての実行の1件の、議案ごとの実行の ID（Workflow のインスタンスではない）。 */
export function batchItemRunInstanceId(
  batch: Pick<AiDraftBatch, "workflowInstanceId">,
  billId: number
): string {
  return `${batch.workflowInstanceId}:${billId}`;
}

/**
 * 議案1件の下書きを作り始める。議案ごとの実行（ai_draft_runs）を足し、対象の議案を「作成中」に
 * して、まとめての実行が進んだ時刻を更新する（1回の batch で）。
 * その議案に実行中の実行があれば（1議案ずつの起動など）、足さずに「飛ばした」にして false を返す。
 */
export async function startAiDraftBatchItemRun(
  db: Database,
  input: { batch: AiDraftBatch; billId: number }
): Promise<boolean> {
  const { batch, billId } = input;
  const runInstanceId = batchItemRunInstanceId(batch, billId);
  const itemWhere = and(
    eq(aiDraftBatchItems.batchId, batch.id),
    eq(aiDraftBatchItems.billId, billId),
    eq(aiDraftBatchItems.status, "pending")
  );
  try {
    await db.batch([
      db.insert(aiDraftRuns).values({
        billId,
        batchId: batch.id,
        workflowInstanceId: runInstanceId,
        modelId: batch.modelId,
        actorUserId: batch.actorUserId,
        actorName: batch.actorName,
        sources: batch.sources,
        sourceTextLength: batch.sourceTextLength,
      }),
      db
        .update(aiDraftBatchItems)
        .set({
          status: "running",
          runId: sql`(select ${aiDraftRuns.id} from ${aiDraftRuns} where ${aiDraftRuns.workflowInstanceId} = ${runInstanceId})`,
          updatedAt: NOW,
        })
        .where(itemWhere),
      db
        .update(aiDraftBatches)
        .set({ lastProgressAt: NOW })
        .where(eq(aiDraftBatches.id, batch.id)),
    ]);
    return true;
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
  }
  await completeAiDraftBatchItem(db, {
    batchId: batch.id,
    billId,
    status: "skipped",
    note: "この議案の下書きを、ほかで作っている最中だった",
  });
  return false;
}

/**
 * 議案1件を終えたことを記録する。対象の議案の状態と、まとめての実行の件数・使った量の合計・
 * 進んだ時刻を更新する（1回の batch で）。作っていない・作成中の議案だけを変える
 * （同じ議案を二重に数えない）。note には、こちらで決めた文だけを入れる。
 */
export async function completeAiDraftBatchItem(
  db: Database,
  input: {
    batchId: number;
    billId: number;
    status: Extract<AiDraftBatchItemStatus, "succeeded" | "failed" | "skipped">;
    coverage?: AiDraftMaterialCoverage | null;
    metrics?: AiDraftRunMetrics | null;
    note?: string | null;
  }
): Promise<boolean> {
  const item = await findAiDraftBatchItem(db, input);
  if (!item || (item.status !== "pending" && item.status !== "running")) {
    return false;
  }
  const usage = input.metrics?.usage;
  const add = (column: AnyColumn, value?: number | null) =>
    sql`${column} + ${value ?? 0}`;
  const counter = {
    succeeded: aiDraftBatches.succeededCount,
    failed: aiDraftBatches.failedCount,
    skipped: aiDraftBatches.skippedCount,
  }[input.status];
  const counterKey = {
    succeeded: "succeededCount",
    failed: "failedCount",
    skipped: "skippedCount",
  }[input.status] as "succeededCount" | "failedCount" | "skippedCount";
  await db.batch([
    db
      .update(aiDraftBatchItems)
      .set({
        status: input.status,
        materialCoverage: input.coverage ?? null,
        note: input.note ?? null,
        updatedAt: NOW,
      })
      .where(
        and(
          eq(aiDraftBatchItems.id, item.id),
          eq(aiDraftBatchItems.status, item.status)
        )
      ),
    db
      .update(aiDraftBatches)
      .set({
        [counterKey]: sql`${counter} + 1`,
        inputTokens: add(aiDraftBatches.inputTokens, usage?.inputTokens),
        outputTokens: add(aiDraftBatches.outputTokens, usage?.outputTokens),
        cacheReadTokens: add(
          aiDraftBatches.cacheReadTokens,
          usage?.cacheReadTokens
        ),
        cacheWriteTokens: add(
          aiDraftBatches.cacheWriteTokens,
          usage?.cacheWriteTokens
        ),
        reasoningTokens: add(
          aiDraftBatches.reasoningTokens,
          usage?.reasoningTokens
        ),
        estimatedCostMicroUsd: add(
          aiDraftBatches.estimatedCostMicroUsd,
          input.metrics?.estimatedCostMicroUsd ?? 0
        ),
        lastProgressAt: NOW,
      })
      .where(eq(aiDraftBatches.id, input.batchId)),
  ]);
  return true;
}

export type AiDraftBatchOutcome =
  | { status: "succeeded" }
  | { status: "stopped"; reason: AiDraftBatchStopReason }
  | { status: "failed"; errorMessage: string };

/**
 * まとめての実行を終える（実行中のときだけ）。まだ作成中の議案ごとの実行が残っていれば
 * 失敗にし、資料の本文を消す（1回の batch で）。errorMessage には、こちらで決めた文と
 * エラーの種類だけを入れる。終えたら true。
 */
export async function finishAiDraftBatch(
  db: Database,
  batchId: number,
  outcome: AiDraftBatchOutcome
): Promise<boolean> {
  const [finished] = await db
    .update(aiDraftBatches)
    .set({
      status: outcome.status,
      stopReason: outcome.status === "stopped" ? outcome.reason : null,
      errorMessage: outcome.status === "failed" ? outcome.errorMessage : null,
      finishedAt: NOW,
    })
    .where(and(eq(aiDraftBatches.id, batchId), isRunning))
    .returning({ id: aiDraftBatches.id });
  await db.batch([
    db
      .update(aiDraftRuns)
      .set({
        status: "failed",
        finishedAt: NOW,
        errorMessage: "まとめての実行が、この議案の途中で終わった",
      })
      .where(
        and(eq(aiDraftRuns.batchId, batchId), eq(aiDraftRuns.status, "running"))
      ),
    db
      .update(aiDraftBatchItems)
      .set({ status: "failed", updatedAt: NOW })
      .where(
        and(
          eq(aiDraftBatchItems.batchId, batchId),
          eq(aiDraftBatchItems.status, "running")
        )
      ),
    db
      .delete(aiDraftBatchSourceTexts)
      .where(eq(aiDraftBatchSourceTexts.batchId, batchId)),
  ]);
  return finished !== undefined;
}

/**
 * 管理者が「止める」を押したことを記録する（実行中で、まだ押されていないときだけ）。
 * Workflow は、次の議案を作る前にこれを見て止まる。記録したら true。
 */
export async function requestAiDraftBatchStop(
  db: Database,
  input: { batchId: number; actorName: string }
): Promise<boolean> {
  const [changed] = await db
    .update(aiDraftBatches)
    .set({ stopRequestedAt: NOW, stopRequestedByName: input.actorName })
    .where(
      and(
        eq(aiDraftBatches.id, input.batchId),
        isRunning,
        sql`${aiDraftBatches.stopRequestedAt} is null`
      )
    )
    .returning({ id: aiDraftBatches.id });
  return changed !== undefined;
}

/**
 * 実行中のまま、指定した時刻より後に進んでいないまとめての実行を、失敗にする（止まったとみなす）。
 * 会期を指定すれば、その会期のものだけ。直した件数を返す。
 */
export async function failStalledAiDraftBatches(
  db: Database,
  input: { sessionId?: number; progressBefore: string }
): Promise<number> {
  const stalled = await db
    .select({ id: aiDraftBatches.id })
    .from(aiDraftBatches)
    .where(
      and(
        isRunning,
        lt(aiDraftBatches.lastProgressAt, input.progressBefore),
        input.sessionId === undefined
          ? undefined
          : eq(aiDraftBatches.sessionId, input.sessionId)
      )
    );
  for (const { id } of stalled) {
    await finishAiDraftBatch(db, id, {
      status: "failed",
      errorMessage: "長く進まなかったため、止まったとみなした",
    });
  }
  return stalled.length;
}

/** まだ実行中のまとめての実行（状態を Workflow に確かめ直すのに使う）。 */
export async function findUnfinishedAiDraftBatches(
  db: Database,
  limit = 5
): Promise<AiDraftBatch[]> {
  return db
    .select()
    .from(aiDraftBatches)
    .where(isRunning)
    .orderBy(desc(aiDraftBatches.startedAt))
    .limit(limit);
}

/**
 * 終わったまとめての実行の資料の本文を消す（終わるときに消し損ねたものの片づけ）。
 * 実行中のものは消さない。消した件数を返す。
 */
export async function deleteFinishedAiDraftBatchSourceTexts(
  db: Database
): Promise<number> {
  const finished = db
    .select({ id: aiDraftBatches.id })
    .from(aiDraftBatches)
    .where(ne(aiDraftBatches.status, "running"));
  const deleted = await db
    .delete(aiDraftBatchSourceTexts)
    .where(sql`${aiDraftBatchSourceTexts.batchId} in ${finished}`)
    .returning({ batchId: aiDraftBatchSourceTexts.batchId });
  return deleted.length;
}

export type AiDraftBatchWithSession = AiDraftBatch & {
  session: Pick<
    typeof assemblySessions.$inferSelect,
    "id" | "kind" | "year" | "month"
  >;
};

/** まとめての実行の記録を、新しい順に返す。会期を指定すれば、その会期のものだけ。 */
export async function findRecentAiDraftBatches(
  db: Database,
  options: { limit: number; sessionId?: number }
): Promise<AiDraftBatchWithSession[]> {
  const rows = await db
    .select({
      batch: aiDraftBatches,
      session: {
        id: assemblySessions.id,
        kind: assemblySessions.kind,
        year: assemblySessions.year,
        month: assemblySessions.month,
      },
    })
    .from(aiDraftBatches)
    .innerJoin(
      assemblySessions,
      eq(aiDraftBatches.sessionId, assemblySessions.id)
    )
    .where(
      options.sessionId === undefined
        ? undefined
        : eq(aiDraftBatches.sessionId, options.sessionId)
    )
    .orderBy(desc(aiDraftBatches.startedAt), desc(aiDraftBatches.id))
    .limit(options.limit);
  return rows.map((row) => ({ ...row.batch, session: row.session }));
}

export type AiDraftBatchItemWithBill = AiDraftBatchItem & {
  bill: Pick<
    typeof bills.$inferSelect,
    "id" | "numberSeries" | "number" | "title" | "publishStatus"
  >;
  run: Pick<
    typeof aiDraftRuns.$inferSelect,
    "status" | "errorMessage" | "estimatedCostMicroUsd" | "durationMs"
  > | null;
};

/** まとめての実行の対象の議案を、作る順に返す（議案と、議案ごとの実行の記録つき）。 */
export async function findAiDraftBatchItems(
  db: Database,
  batchId: number
): Promise<AiDraftBatchItemWithBill[]> {
  const rows = await db
    .select({
      item: aiDraftBatchItems,
      bill: {
        id: bills.id,
        numberSeries: bills.numberSeries,
        number: bills.number,
        title: bills.title,
        publishStatus: bills.publishStatus,
      },
      run: {
        id: aiDraftRuns.id,
        status: aiDraftRuns.status,
        errorMessage: aiDraftRuns.errorMessage,
        estimatedCostMicroUsd: aiDraftRuns.estimatedCostMicroUsd,
        durationMs: aiDraftRuns.durationMs,
      },
    })
    .from(aiDraftBatchItems)
    .innerJoin(bills, eq(aiDraftBatchItems.billId, bills.id))
    .leftJoin(aiDraftRuns, eq(aiDraftBatchItems.runId, aiDraftRuns.id))
    .where(eq(aiDraftBatchItems.batchId, batchId))
    .orderBy(asc(aiDraftBatchItems.position));
  return rows.map((row) => ({
    ...row.item,
    bill: row.bill,
    run:
      row.run && row.run.id !== null
        ? {
            status: row.run.status,
            errorMessage: row.run.errorMessage,
            estimatedCostMicroUsd: row.run.estimatedCostMicroUsd,
            durationMs: row.run.durationMs,
          }
        : null,
  }));
}
