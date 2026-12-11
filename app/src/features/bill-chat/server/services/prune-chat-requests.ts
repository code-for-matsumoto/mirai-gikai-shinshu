import type { Database } from "#src/lib/database.ts";
import {
  CHAT_PRUNE_LIMIT,
  CHAT_RETENTION_DAYS,
  CHAT_SESSION_HASH_RETENTION_HOURS,
} from "../../shared/utils/chat-settings.ts";
import {
  clearOldChatSessionHashes,
  deleteOldChatRequests,
} from "../repositories/chat-request-repository.ts";

const HOUR_MS = 60 * 60 * 1000;

/**
 * AI チャットの記録を片づける。取り込みの Workflow の最後に呼ぶ
 * （error-reports の prune-error-reports.ts と同じ形）。
 * - CHAT_SESSION_HASH_RETENTION_HOURS 時間より前の行の、セッションの値のハッシュを消す
 * - CHAT_RETENTION_DAYS 日より前の行（質問と答えの本文を含む）を消す
 * それぞれ1回 CHAT_PRUNE_LIMIT 行まで。消した数を返す。
 */
export async function pruneChatRequests(
  db: Database,
  now: Date
): Promise<{ clearedSessionHashes: number; deletedRequests: number }> {
  const clearedSessionHashes = await clearOldChatSessionHashes(db, {
    createdBefore: new Date(
      now.getTime() - CHAT_SESSION_HASH_RETENTION_HOURS * HOUR_MS
    ),
    limit: CHAT_PRUNE_LIMIT,
  });
  const deletedRequests = await deleteOldChatRequests(db, {
    createdBefore: new Date(now.getTime() - CHAT_RETENTION_DAYS * 24 * HOUR_MS),
    limit: CHAT_PRUNE_LIMIT,
  });
  return { clearedSessionHashes, deletedRequests };
}
