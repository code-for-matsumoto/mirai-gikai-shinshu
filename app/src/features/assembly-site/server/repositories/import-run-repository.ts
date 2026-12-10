import { assemblySiteImportRuns } from "@schema";
import { and, desc, eq, gte, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type { SessionTerm } from "../../shared/types/assembly-site-pages.ts";
import type {
  ImportRunStatus,
  ImportRunTrigger,
} from "../../shared/types/import-run-values.ts";

export type ImportRun = typeof assemblySiteImportRuns.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 取り込みの実行が始まったことを記録する。同じ Workflow のインスタンスの記録が
 * すでにあれば何もしない（起動した側と Workflow の側の両方から呼ぶため）。
 */
export async function recordImportRunStarted(
  db: Database,
  input: {
    workflowInstanceId: string;
    trigger: ImportRunTrigger;
    terms: SessionTerm[] | null;
  }
): Promise<void> {
  await db
    .insert(assemblySiteImportRuns)
    .values({ ...input, status: "running" })
    .onConflictDoNothing({
      target: assemblySiteImportRuns.workflowInstanceId,
    });
}

/** 実行が終わったことを記録する。実行中の記録だけを変える。 */
export async function recordImportRunFinished(
  db: Database,
  workflowInstanceId: string,
  outcome:
    | { status: "succeeded"; result: Record<string, unknown> }
    | { status: "failed"; errorMessage: string }
): Promise<void> {
  await db
    .update(assemblySiteImportRuns)
    .set({
      status: outcome.status,
      finishedAt: NOW,
      result: outcome.status === "succeeded" ? outcome.result : null,
      errorMessage: outcome.status === "failed" ? outcome.errorMessage : null,
    })
    .where(
      and(
        eq(assemblySiteImportRuns.workflowInstanceId, workflowInstanceId),
        eq(assemblySiteImportRuns.status, "running")
      )
    );
}

/** 実行の記録を、新しい順に返す。 */
export async function findRecentImportRuns(
  db: Database,
  limit = 10
): Promise<ImportRun[]> {
  return db
    .select()
    .from(assemblySiteImportRuns)
    .orderBy(
      desc(assemblySiteImportRuns.startedAt),
      desc(assemblySiteImportRuns.id)
    )
    .limit(limit);
}

/**
 * 指定した時刻（`YYYY-MM-DDTHH:MM:SSZ`）より後に始まり、まだ実行中の記録。
 * 二重の起動を止めるのに使う。古すぎる「実行中」は、止まったものとみなして数えない。
 */
export async function findRunningImportRuns(
  db: Database,
  startedAfter: string
): Promise<ImportRun[]> {
  return db
    .select()
    .from(assemblySiteImportRuns)
    .where(
      and(
        eq(assemblySiteImportRuns.status, "running" satisfies ImportRunStatus),
        gte(assemblySiteImportRuns.startedAt, startedAfter)
      )
    )
    .orderBy(desc(assemblySiteImportRuns.startedAt));
}

/** まだ実行中になっている記録（古いものも含む）。状態を Workflow に確かめ直すのに使う。 */
export async function findUnfinishedImportRuns(
  db: Database,
  limit = 5
): Promise<ImportRun[]> {
  return db
    .select()
    .from(assemblySiteImportRuns)
    .where(eq(assemblySiteImportRuns.status, "running"))
    .orderBy(desc(assemblySiteImportRuns.startedAt))
    .limit(limit);
}
