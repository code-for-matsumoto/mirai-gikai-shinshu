import type { Database } from "#src/lib/database.ts";
import {
  REPORT_PRUNE_LIMIT,
  RESOLVED_REPORT_RETENTION_DAYS,
} from "../../shared/utils/error-report-settings.ts";
import { deleteResolvedErrorReports } from "../repositories/error-report-repository.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 対応済みにしてから RESOLVED_REPORT_RETENTION_DAYS 日たった報告を消す。
 * 取り込みの Workflow の最後に呼ぶ（古い取得記録を消すのと同じ場所）。
 * 消した数を返す。
 */
export async function pruneErrorReports(
  db: Database,
  now: Date
): Promise<number> {
  return deleteResolvedErrorReports(db, {
    resolvedBefore: new Date(
      now.getTime() - RESOLVED_REPORT_RETENTION_DAYS * DAY_MS
    ),
    limit: REPORT_PRUNE_LIMIT,
  });
}
