import { fetchRecords } from "@schema";
import { and, desc, eq, gte, ne, sql } from "void/db";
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

/** 取り込みの状態の判断（assessImportHealth）に使う、取得記録の列。 */
export type FetchRecordOutcomeRow = Pick<
  FetchRecord,
  "id" | "url" | "pageKind" | "outcome" | "fetchedAt"
>;

/**
 * 指定した時刻（`YYYY-MM-DDTHH:MM:SSZ`）以降の取得記録を、新しい順に返す。
 * 本文や失敗の内容は返さない（ページごとに、続けて失敗しているかを見るだけ）。
 */
export async function findFetchRecordOutcomesSince(
  db: Database,
  since: string,
  limit = 500
): Promise<FetchRecordOutcomeRow[]> {
  return db
    .select({
      id: fetchRecords.id,
      url: fetchRecords.url,
      pageKind: fetchRecords.pageKind,
      outcome: fetchRecords.outcome,
      fetchedAt: fetchRecords.fetchedAt,
    })
    .from(fetchRecords)
    .where(gte(fetchRecords.fetchedAt, since))
    .orderBy(desc(fetchRecords.fetchedAt), desc(fetchRecords.id))
    .limit(limit);
}

/**
 * 指定した時刻より前の取得記録を、古い順に limit 件まで消す。消した件数を返す。
 * URL ごとの最新の成功の記録（findLatestSucceededFetchRecord が返すもの）は、
 * 古くても残す。内容が変わったかの判断と、出典の「最終確認日」に使うため。
 */
export async function deleteOldFetchRecords(
  db: Database,
  input: { before: string; limit: number }
): Promise<number> {
  const deleted = await db
    .delete(fetchRecords)
    .where(
      sql`${fetchRecords.id} in (
        select old.id from fetch_records as old
        where old.fetched_at < ${input.before}
          and old.id not in (
            select latest.id from (
              select id, row_number() over (
                partition by url order by fetched_at desc, id desc
              ) as rank
              from fetch_records
              where outcome = 'succeeded'
            ) as latest
            where latest.rank = 1
          )
        order by old.fetched_at, old.id
        limit ${input.limit}
      )`
    )
    .returning({ id: fetchRecords.id });
  return deleted.length;
}
