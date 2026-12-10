/** 公開ページに出すテーマ（テーマのページへのリンク）。 */
export type ThemeLink = {
  slug: string;
  name: string;
};

/** テーマの一覧とトップに出すテーマ。件数は、公開している議案の数。 */
export type ThemeSummary = ThemeLink & {
  description: string;
  billCount: number;
};

/** テーマの行から、公開ページに出す値だけを取り出す。 */
export function toThemeLink(theme: ThemeLink): ThemeLink {
  return { slug: theme.slug, name: theme.name };
}
