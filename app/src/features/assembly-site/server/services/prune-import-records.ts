import type { Database } from "#src/lib/database.ts";
import { toDbTimestamp } from "../../shared/utils/import-run-state.ts";
import {
  FETCH_RECORD_RETENTION_DAYS,
  IMPORT_RUN_RETENTION_DAYS,
  RECORD_PRUNE_LIMIT,
} from "../assembly-site-settings.ts";
import { deleteOldFetchRecords } from "../repositories/fetch-record-repository.ts";
import { deleteOldImportRuns } from "../repositories/import-run-repository.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export type PruneResult = { fetchRecords: number; importRuns: number };

/**
 * 古い取得記録と、取り込みの実行の記録を消す。取り込みの Workflow の最後に呼ぶ。
 * 残す日数と1回に消す上限は assembly-site-settings.ts にある。
 */
export async function pruneImportRecords(
  db: Database,
  now: Date
): Promise<PruneResult> {
  const daysBefore = (days: number) =>
    toDbTimestamp(new Date(now.getTime() - days * DAY_MS));
  const fetchRecords = await deleteOldFetchRecords(db, {
    before: daysBefore(FETCH_RECORD_RETENTION_DAYS),
    limit: RECORD_PRUNE_LIMIT,
  });
  const importRuns = await deleteOldImportRuns(db, {
    before: daysBefore(IMPORT_RUN_RETENTION_DAYS),
    limit: RECORD_PRUNE_LIMIT,
  });
  return { fetchRecords, importRuns };
}
