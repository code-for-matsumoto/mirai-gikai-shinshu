import { Link } from "@void/react";
import { ChevronRight, Tag } from "lucide-react";
import type {
  ThemeLink,
  ThemeSummary,
} from "../../shared/types/theme-summary.ts";
import { themeHref } from "../../shared/utils/public-theme-paths.ts";

/**
 * テーマのボタンを並べる（トップの「テーマから探す」とテーマのページの下）。
 * 件数は、公開している議案の数。並びは運営者が決めた並び順のまま（多い順にしない）。
 */
export function ThemeButtons({ themes }: { themes: ThemeSummary[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {themes.map((theme) => (
        <li key={theme.slug}>
          <Link
            href={themeHref(theme.slug)}
            className="flex min-h-14 items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 font-bold text-primary hover:border-primary hover:bg-surface-muted"
          >
            <span className="leading-snug">{theme.name}</span>
            <span className="shrink-0 text-sm font-normal text-ink-muted">
              {theme.billCount}件
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** テーマの一覧のページ。名前・説明・件数を、1つずつ行にして出す。 */
export function ThemeDirectory({ themes }: { themes: ThemeSummary[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {themes.map((theme) => (
        <li key={theme.slug}>
          <Link
            href={themeHref(theme.slug)}
            className="group flex items-center justify-between gap-4 py-4"
          >
            <span className="min-w-0 space-y-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg font-bold text-primary underline-offset-4 group-hover:underline">
                  {theme.name}
                </span>
                <span className="text-sm text-ink-muted">
                  議案 {theme.billCount}件
                </span>
              </span>
              {theme.description && (
                <span className="block text-sm leading-relaxed text-ink">
                  {theme.description}
                </span>
              )}
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-ink-muted"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 議案に付いているテーマ（議案のページ・カード）。テーマのページへのリンク。 */
export function ThemeTags({
  themes,
  label = "テーマ",
}: {
  themes: ThemeLink[];
  /** 読み上げで、何の並びかを伝える。 */
  label?: string;
}) {
  if (themes.length === 0) {
    return null;
  }
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {themes.map((theme) => (
        <li key={theme.slug}>
          <Link
            href={themeHref(theme.slug)}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border border-primary px-3 py-1 text-sm text-primary hover:bg-surface-muted"
          >
            <Tag aria-hidden="true" className="size-3.5" />
            {theme.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
