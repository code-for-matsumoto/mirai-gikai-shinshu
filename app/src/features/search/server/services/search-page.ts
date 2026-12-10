import {
  type BillCard,
  buildBillCards,
} from "#src/features/bills/server/services/bill-cards.ts";
import type { Database } from "#src/lib/database.ts";
import { parseSearchQuery } from "../../shared/utils/search-query.ts";
import { searchPublishedBills } from "../repositories/bill-search-repository.ts";

/*
 * 検索のページ（/search?q=）のデータ。検索語は、探すのに使うだけで、
 * DB・ログ・エラーの文言・操作の記録に残さない。
 */

/** 一度に出す結果の数。これより多ければ、語を足して絞るようにうながす。 */
export const SEARCH_RESULT_LIMIT = 50;

export type SearchPageData = {
  /** 入力欄に戻す検索語。空・空白だけなら null（検索しない）。 */
  query: string | null;
  results: BillCard[];
  /** 出しきれなかった結果があるか。 */
  hasMore: boolean;
};

export async function loadSearchPage(
  db: Database,
  rawQuery: string | string[] | undefined,
  today: string
): Promise<SearchPageData> {
  const parsed = parseSearchQuery(rawQuery);
  if (!parsed) {
    return { query: null, results: [], hasMore: false };
  }
  const rows = await searchPublishedBills(
    db,
    parsed.terms,
    SEARCH_RESULT_LIMIT + 1
  );
  const shown = rows.slice(0, SEARCH_RESULT_LIMIT);
  return {
    query: parsed.text,
    results: await buildBillCards(db, shown, today),
    hasMore: rows.length > SEARCH_RESULT_LIMIT,
  };
}
