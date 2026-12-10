import { type RouteUrl, routeUrl } from "void/routes";
import { themeShareImagePath } from "#src/features/share-images/shared/utils/share-image-meta.ts";

/** テーマの一覧のページ。 */
export const THEMES_PATH = "/themes";

/** テーマのページ（`/themes/childcare`）。 */
export function themeHref(themeSlug: string) {
  return routeUrl("/themes/[themeSlug]", { params: { themeSlug } });
}

/** テーマのページのパス（キャッシュを消すとき用）。 */
export function getPublicThemePath(themeSlug: string): RouteUrl {
  return themeHref(themeSlug) as RouteUrl;
}

/**
 * テーマそのもの（名前・説明・並び順）を変えた・足した・消したときに、キャッシュを消すパス。
 * トップ（テーマから探す）、テーマの一覧、テーマのページと、その共有用の画像（名前が入る）。
 * 議案のページにもテーマの名前が出るが、数が多いので、名前や説明を直したときは消さない
 * （revalidate の秒数で入れ替わる）。消したときは、付いていた議案のページも消す
 * （getPublicPathsForBills。消したテーマのページへのリンクを残さないため）。
 */
export function getPublicPathsForTheme(themeSlug: string): RouteUrl[] {
  return [
    "/",
    THEMES_PATH,
    getPublicThemePath(themeSlug),
    themeShareImagePath(themeSlug) as RouteUrl,
  ];
}

/**
 * 議案に付けたテーマのページのパス（議案の公開・非公開・保存・テーマの付け外しのとき）。
 * テーマの一覧（件数）と、付いている・付いていたテーマのページ。
 */
export function getPublicPathsForBillThemes(themeSlugs: string[]): RouteUrl[] {
  if (themeSlugs.length === 0) {
    return [];
  }
  return [THEMES_PATH, ...new Set(themeSlugs.map(getPublicThemePath))];
}
