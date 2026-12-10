import { sql } from "void/db";
import type { Database } from "#src/lib/database.ts";

/**
 * DB に届くかを確かめる（`/api/health`）。表を読まない軽いクエリを1つだけ投げる。
 * 届かなければ例外を投げる。
 */
export async function pingDatabase(db: Database): Promise<void> {
  await db.run(sql`select 1`);
}
