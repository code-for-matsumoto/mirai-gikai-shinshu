import { fetchRecords } from "@schema";
import { and, desc, eq, ne } from "void/db";
import type { Database } from "#src/lib/database.ts";

export type FetchRecord = typeof fetchRecords.$inferSelect;
export type NewFetchRecord = Omit<
  typeof fetchRecords.$inferInsert,
  "id" | "fetchedAt"
>;

/** 取得記録を1行足す。 */
export async function createFetchRecord(
  db: Database,
  input: NewFetchRecord
): Promise<FetchRecord> {
  const [created] = await db.insert(fetchRecords).values(input).returning();
  return created;
}

/**
 * その URL を最後にうまく読めたときの記録。内容が変わったかの判断と、
 * 出典の「最終確認日」に使う。
 */
export async function findLatestSucceededFetchRecord(
  db: Database,
  url: string
): Promise<FetchRecord | null> {
  const [record] = await db
    .select()
    .from(fetchRecords)
    .where(
      and(eq(fetchRecords.url, url), eq(fetchRecords.outcome, "succeeded"))
    )
    .orderBy(desc(fetchRecords.fetchedAt), desc(fetchRecords.id))
    .limit(1);
  return record ?? null;
}

/** その URL の取得記録を、新しい順に返す。 */
export async function findFetchRecordsByUrl(
  db: Database,
  url: string,
  limit = 20
): Promise<FetchRecord[]> {
  return db
    .select()
    .from(fetchRecords)
    .where(eq(fetchRecords.url, url))
    .orderBy(desc(fetchRecords.fetchedAt), desc(fetchRecords.id))
    .limit(limit);
}

/**
 * 取得記録を、新しい順に返す（管理画面の「直近の取得記録」）。
 * problemsOnly を立てると、うまく読めなかったもの（succeeded 以外）だけを返す。
 */
export async function findRecentFetchRecords(
  db: Database,
  options: { limit?: number; problemsOnly?: boolean } = {}
): Promise<FetchRecord[]> {
  return db
    .select()
    .from(fetchRecords)
    .where(
      options.problemsOnly ? ne(fetchRecords.outcome, "succeeded") : undefined
    )
    .orderBy(desc(fetchRecords.fetchedAt), desc(fetchRecords.id))
    .limit(options.limit ?? 50);
}
