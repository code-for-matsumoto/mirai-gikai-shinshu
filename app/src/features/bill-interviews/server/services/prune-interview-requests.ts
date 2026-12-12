import type { Database } from "#src/lib/database.ts";
import {
  INTERVIEW_PRUNE_LIMIT,
  INTERVIEW_REQUEST_RETENTION_DAYS,
  INTERVIEW_SESSION_HASH_RETENTION_HOURS,
} from "../../shared/utils/interview-settings.ts";
import {
  clearOldInterviewSessionHashes,
  deleteOldInterviewRequests,
} from "../repositories/interview-request-repository.ts";

const HOUR_MS = 60 * 60 * 1000;

/**
 * AI インタビューの使った量の記録を片づける。取り込みの Workflow の最後に呼ぶ
 * （AI チャットの prune-chat-requests.ts と同じ形）。回答（interview_responses）は消さない
 * （保存する期間は決めていない。2026-12-11 に運営者が決めた）。
 * - INTERVIEW_SESSION_HASH_RETENTION_HOURS 時間より前の行の、セッションの値のハッシュを消す
 * - INTERVIEW_REQUEST_RETENTION_DAYS 日より前の行を消す
 * それぞれ1回 INTERVIEW_PRUNE_LIMIT 行まで。消した数を返す。
 */
export async function pruneInterviewRequests(
  db: Database,
  now: Date
): Promise<{ clearedSessionHashes: number; deletedRequests: number }> {
  const clearedSessionHashes = await clearOldInterviewSessionHashes(db, {
    createdBefore: new Date(
      now.getTime() - INTERVIEW_SESSION_HASH_RETENTION_HOURS * HOUR_MS
    ),
    limit: INTERVIEW_PRUNE_LIMIT,
  });
  const deletedRequests = await deleteOldInterviewRequests(db, {
    createdBefore: new Date(
      now.getTime() - INTERVIEW_REQUEST_RETENTION_DAYS * 24 * HOUR_MS
    ),
    limit: INTERVIEW_PRUNE_LIMIT,
  });
  return { clearedSessionHashes, deletedRequests };
}
