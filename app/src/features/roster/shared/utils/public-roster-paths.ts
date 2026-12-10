import { type RouteUrl, routeUrl } from "void/routes";

/**
 * 名簿の公開ページの URL。DB の id を使わず、議員はふりがなから作った slug、
 * 選挙区は県議会サイトの名簿のアンカーの名前を使う（取り込みをやり直しても変わらない）。
 */

/** 議員の一覧の、選挙区の見出しの id（`/members#district-naganosi`）。 */
export function districtAnchor(districtSlug: string): string {
  return `district-${districtSlug}`;
}

/** 議員のページ（`/members/aoki-takashi`）。 */
export function memberHref(memberSlug: string) {
  return routeUrl("/members/[memberSlug]", { params: { memberSlug } });
}

/** 議員の一覧の、その選挙区の位置。 */
export function districtHref(districtSlug: string) {
  return routeUrl("/members", { hash: districtAnchor(districtSlug) });
}

/** 名簿の一覧のページ。 */
export const ROSTER_LIST_PATHS: RouteUrl[] = [
  "/members",
  "/factions",
  "/committees",
];

/**
 * 名簿の版を公開したときに、キャッシュを消す公開ページの URL。
 * 一覧と、前の版と新しい版の両方の議員のページ（いなくなった議員のページも消す）。
 */
export function getPublicRosterPaths(
  memberSlugs: Iterable<string>
): RouteUrl[] {
  const memberPaths = [...new Set(memberSlugs)].map((slug) => memberHref(slug));
  return [...ROSTER_LIST_PATHS, ...memberPaths];
}
