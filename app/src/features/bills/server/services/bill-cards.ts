import { findPublishedExplanationDigests } from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import { findThemesByBillIds } from "#src/features/themes/server/repositories/theme-repository.ts";
import {
  type ThemeLink,
  toThemeLink,
} from "#src/features/themes/shared/types/theme-summary.ts";
import type { Database } from "#src/lib/database.ts";
import {
  type BillWithSession,
  findFeaturedPublishedBills,
} from "../repositories/bill-repository.ts";
import {
  type SessionBillEntry,
  toSessionBillEntry,
} from "./public-bill-pages.ts";

/*
 * 議案のカード（トップの「注目の議案」と検索の結果）。会期をまたぐ一覧の1件に、
 * 付いているテーマと、公開している解説の見出し・要約（あれば）を足す。
 * 渡す議案は、公開ページ用の読み出しで読んだ、公開しているものだけにする。
 */

export type BillCard = SessionBillEntry & {
  themes: ThemeLink[];
  /** 公開している解説の見出しと要約（「ふつう」を優先）。解説がなければ null。 */
  explanation: { headline: string; summary: string } | null;
  /**
   * 「くわしく」の解説の見出しと要約。「ふつう」と「くわしく」の両方を公開しているときだけ
   * 入れる（ヘッダーの「くわしく」のスイッチで、explanation と入れ替えて出す）。
   */
  detailedExplanation: { headline: string; summary: string } | null;
};

/** トップに出す注目の議案の数。指定がこれより多ければ、新しく指定したものから出す。 */
export const HOME_FEATURED_BILL_LIMIT = 6;

export async function buildBillCards(
  db: Database,
  rows: BillWithSession[],
  today: string
): Promise<BillCard[]> {
  const billIds = rows.map((row) => row.bill.id);
  const [themesByBill, digests] = await Promise.all([
    findThemesByBillIds(db, billIds),
    findPublishedExplanationDigests(db, billIds),
  ]);
  return rows.map((row) => {
    const own = digests.filter((digest) => digest.billId === row.bill.id);
    const standard = own.find((item) => item.level === "standard") ?? null;
    const detailed = own.find((item) => item.level === "detailed") ?? null;
    const digest = standard ?? own.at(0) ?? null;
    return {
      ...toSessionBillEntry(row, today),
      themes: (themesByBill.get(row.bill.id) ?? []).map(toThemeLink),
      explanation: digest
        ? { headline: digest.headline, summary: digest.summary }
        : null,
      detailedExplanation:
        standard && detailed
          ? { headline: detailed.headline, summary: detailed.summary }
          : null,
    };
  });
}

/** トップの「注目の議案」。公開している議案だけを、新しく指定した順に出す。 */
export async function loadFeaturedBillCards(
  db: Database,
  today: string
): Promise<BillCard[]> {
  const rows = await findFeaturedPublishedBills(db, HOME_FEATURED_BILL_LIMIT);
  return buildBillCards(db, rows, today);
}
