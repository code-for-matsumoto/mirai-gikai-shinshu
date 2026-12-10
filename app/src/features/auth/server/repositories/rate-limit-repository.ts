import { rateLimitTable } from "@auth-schema";
import { sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import {
  RATE_LIMIT_PRUNE_LIMIT,
  RATE_LIMIT_RETENTION_MS,
} from "../../shared/utils/auth-settings.ts";

/**
 * ログインの試行の回数を数えた行（rateLimit）のうち、古いものを消す。
 * Better Auth は、IP とパスごとに1行を作って使い回すが、消さないので、
 * 来た IP の数だけ増え続ける。lastRequest はミリ秒の時刻。
 * 消した行の数を返す。
 */
export async function deleteOldRateLimits(
  db: Database,
  now: Date,
  limit: number = RATE_LIMIT_PRUNE_LIMIT
): Promise<number> {
  const before = now.getTime() - RATE_LIMIT_RETENTION_MS;
  const deleted = await db
    .delete(rateLimitTable)
    .where(
      sql`${rateLimitTable.id} in (
        select old.id from rateLimit as old
        where old.lastRequest < ${before}
        order by old.lastRequest
        limit ${limit}
      )`
    )
    .returning({ id: rateLimitTable.id });
  return deleted.length;
}
