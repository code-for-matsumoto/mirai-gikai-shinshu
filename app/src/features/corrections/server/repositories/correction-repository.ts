import { corrections } from "@schema";
import { desc, eq } from "void/db";
import type { Href } from "void/routes";
import type { Correction } from "#src/features/site-policies/shared/types/policy-document.ts";
import type { Database } from "#src/lib/database.ts";

/*
 * 訂正の記録。足すことと読むことだけができる。
 * 一度足した記録は、消したり書き換えたりしない（訂正の方針）ので、
 * 更新・削除の関数は作らない。
 */

export type NewCorrection = {
  correctedOn: string;
  billId: number | null;
  pagePath: string;
  pageTitle: string;
  summary: string;
  reason: string;
};

const columns = {
  date: corrections.correctedOn,
  pagePath: corrections.pagePath,
  pageTitle: corrections.pageTitle,
  summary: corrections.summary,
  reason: corrections.reason,
};

/** 新しい順（直した日の新しい順、同じ日は足した順の逆）。 */
const newestFirst = [desc(corrections.correctedOn), desc(corrections.id)];

/** 訂正の記録を1件足す。 */
export async function addCorrection(
  db: Database,
  input: NewCorrection
): Promise<void> {
  await db.insert(corrections).values(input);
}

/** すべての訂正の記録を、新しい順に返す（訂正の履歴のページ）。 */
export async function findCorrections(db: Database): Promise<Correction[]> {
  const rows = await db
    .select(columns)
    .from(corrections)
    .orderBy(...newestFirst);
  return rows.map((row) => ({ ...row, pagePath: row.pagePath as Href }));
}

/** 議案の訂正の記録を、新しい順に返す（議案のページ）。 */
export async function findCorrectionsByBillId(
  db: Database,
  billId: number
): Promise<Correction[]> {
  const rows = await db
    .select(columns)
    .from(corrections)
    .where(eq(corrections.billId, billId))
    .orderBy(...newestFirst);
  return rows.map((row) => ({ ...row, pagePath: row.pagePath as Href }));
}
