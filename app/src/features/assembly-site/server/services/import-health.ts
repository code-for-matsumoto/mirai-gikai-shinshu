import type { Database } from "#src/lib/database.ts";
import {
  assessImportHealth,
  fetchProblemsSince,
  type ImportHealth,
} from "../../shared/utils/assess-import-health.ts";
import { findFetchRecordOutcomesSince } from "../repositories/fetch-record-repository.ts";
import {
  findLatestSucceededImportRun,
  findRecentImportRuns,
  findUnfinishedImportRuns,
} from "../repositories/import-run-repository.ts";

/**
 * 管理画面のトップに出す、取り込みの状態。
 * 「実行中」のままの記録は、先に reconcileImportRuns で Workflow に確かめ直しておく。
 */
export async function loadImportHealth(
  db: Database,
  now: Date
): Promise<ImportHealth> {
  const [[latestRun], latestSucceededRun, unfinishedRuns, recentFetchRecords] =
    await Promise.all([
      findRecentImportRuns(db, 1),
      findLatestSucceededImportRun(db),
      findUnfinishedImportRuns(db, 20),
      findFetchRecordOutcomesSince(db, fetchProblemsSince(now)),
    ]);
  return assessImportHealth({
    latestRun: latestRun ?? null,
    latestSucceededRun,
    unfinishedRuns,
    recentFetchRecords,
    now,
  });
}
