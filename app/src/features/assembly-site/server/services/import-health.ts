import type { Database } from "#src/lib/database.ts";
import {
  assessImportHealth,
  fetchProblemsSince,
  type ImportHealth,
} from "../../shared/utils/assess-import-health.ts";
import { findFetchRecordOutcomesSince } from "../repositories/fetch-record-repository.ts";
import {
  findLatestImportRun,
  findLatestSucceededImportRun,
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
  // 議案の取り込み（1日2回）と名簿の取り込み（1日1回）は、分けて見る。
  // 名簿の実行が完了していても、議案の取り込みの失敗に気づけるようにするため。
  const [
    latestRun,
    latestSucceededRun,
    latestRosterRun,
    unfinishedRuns,
    recentFetchRecords,
  ] = await Promise.all([
    findLatestImportRun(db, "bills"),
    findLatestSucceededImportRun(db, "bills"),
    findLatestImportRun(db, "roster"),
    findUnfinishedImportRuns(db, 20),
    findFetchRecordOutcomesSince(db, fetchProblemsSince(now)),
  ]);
  return assessImportHealth({
    latestRun,
    latestSucceededRun,
    latestRosterRun,
    unfinishedRuns,
    recentFetchRecords,
    now,
  });
}
