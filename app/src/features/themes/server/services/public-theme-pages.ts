import {
  type SessionBillEntry,
  toSessionBillEntry,
} from "#src/features/bills/server/services/public-bill-pages.ts";
import type { Database } from "#src/lib/database.ts";
import type { ThemeSummary } from "../../shared/types/theme-summary.ts";
import {
  countPublishedBillsByTheme,
  findPublishedBillsByThemeId,
  findThemeBySlug,
  findThemes,
} from "../repositories/theme-repository.ts";

/*
 * 公開ページ（テーマの一覧・テーマのページ・トップの「テーマから探す」）に渡すデータ。
 * 議案は、公開しているものだけを読む（findPublished…）。テーマに順位や点数は付けない
 * （並びは運営者が決めた並び順）。
 */

/** テーマの一覧（並び順）。議案がまだないテーマも出す（件数は 0）。 */
export async function loadThemeSummaries(
  db: Database
): Promise<ThemeSummary[]> {
  const [themes, counts] = await Promise.all([
    findThemes(db),
    countPublishedBillsByTheme(db),
  ]);
  return themes.map((theme) => ({
    slug: theme.slug,
    name: theme.name,
    description: theme.description,
    billCount: counts.get(theme.id) ?? 0,
  }));
}

export type ThemePageData = {
  theme: { slug: string; name: string; description: string };
  bills: SessionBillEntry[];
  /** ほかのテーマ（ページの下で、続けて探せるように）。 */
  otherThemes: ThemeSummary[];
};

/** テーマのページ。ないテーマなら null（404 にする）。議案がなくても、テーマがあれば出す。 */
export async function loadThemePage(
  db: Database,
  slug: string,
  today: string
): Promise<ThemePageData | null> {
  const theme = await findThemeBySlug(db, slug);
  if (!theme) {
    return null;
  }
  const [bills, summaries] = await Promise.all([
    findPublishedBillsByThemeId(db, theme.id),
    loadThemeSummaries(db),
  ]);
  return {
    theme: {
      slug: theme.slug,
      name: theme.name,
      description: theme.description,
    },
    bills: bills.map((entry) => toSessionBillEntry(entry, today)),
    otherThemes: summaries.filter((summary) => summary.slug !== theme.slug),
  };
}
