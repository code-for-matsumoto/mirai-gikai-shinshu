import { routeUrl } from "void/routes";
import { type BillListFilter, toBillListQuery } from "./bill-list-filter.ts";

/** 会期のページの、議案の一覧の見出しの id（絞り込みのあと、ここへ移る）。 */
export const BILL_LIST_ANCHOR = "bills";

/** 会期のページ（`/sessions/2026-11-regular`）。 */
export function sessionHref(sessionSlug: string) {
  return routeUrl("/sessions/[sessionSlug]", {
    params: { sessionSlug },
  });
}

/**
 * 会期のページを、絞り込みの条件つきで開く URL。
 * 絞り込んだあとに一覧の位置へ移るよう、アンカーを付ける。
 */
export function sessionFilterHref(sessionSlug: string, filter: BillListFilter) {
  return routeUrl("/sessions/[sessionSlug]", {
    params: { sessionSlug },
    query: toBillListQuery(filter),
    hash: BILL_LIST_ANCHOR,
  });
}

/** 議案の詳細（`/sessions/2026-11-regular/bills/governor-1`）。 */
export function billHref(sessionSlug: string, billSlug: string) {
  return routeUrl("/sessions/[sessionSlug]/bills/[billSlug]", {
    params: { sessionSlug, billSlug },
  });
}
