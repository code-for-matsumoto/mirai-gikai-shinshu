import { z } from "zod";
import {
  THEME_DESCRIPTION_MAX_LENGTH,
  THEME_NAME_MAX_LENGTH,
  THEME_SLUG_MAX_LENGTH,
  THEME_SORT_ORDER_MAX,
} from "../types/theme-values.ts";

/**
 * 管理画面のテーマのフォームの検証。フォームの値は文字列で届く。
 * slug は公開ページの URL になるので、作るときにだけ受け取り、編集では変えない。
 */

/** 英小文字・数字と、間のハイフンだけ（`health-welfare`）。DB の CHECK 制約と同じ決まり。 */
export function isThemeSlug(value: string): boolean {
  return (
    value.length >= 1 &&
    value.length <= THEME_SLUG_MAX_LENGTH &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  );
}

const nameField = z
  .string({ error: "名前を入れてください" })
  .trim()
  .min(1, { error: "名前を入れてください" })
  .max(THEME_NAME_MAX_LENGTH, {
    error: `名前は${THEME_NAME_MAX_LENGTH}文字までにしてください`,
  });

const descriptionField = z
  .string()
  .optional()
  .transform((value) => (value ?? "").trim())
  .pipe(
    z.string().max(THEME_DESCRIPTION_MAX_LENGTH, {
      error: `説明は${THEME_DESCRIPTION_MAX_LENGTH}文字までにしてください`,
    })
  );

const sortOrderField = z.coerce
  .number({ error: "並び順は数で入れてください" })
  .int({ error: "並び順は整数で入れてください" })
  .min(0, { error: "並び順は0以上にしてください" })
  .max(THEME_SORT_ORDER_MAX, {
    error: `並び順は${THEME_SORT_ORDER_MAX}までにしてください`,
  });

export const themeEditFormSchema = z.object({
  name: nameField,
  description: descriptionField,
  sortOrder: sortOrderField,
});
export type ThemeEditValues = z.output<typeof themeEditFormSchema>;

export const themeCreateFormSchema = themeEditFormSchema.extend({
  slug: z
    .string({ error: "URL に使う名前を入れてください" })
    .trim()
    .toLowerCase()
    .refine(isThemeSlug, {
      error: `URL に使う名前は、英小文字・数字とハイフンで${THEME_SLUG_MAX_LENGTH}文字までにしてください（例: health-welfare）`,
    }),
});
export type ThemeCreateValues = z.output<typeof themeCreateFormSchema>;

/**
 * 議案に付けるテーマ（チェックしたテーマの id）。何も選ばなければ、すべて外す。
 * チェックボックスが1つだけ送られると配列にならないので、配列にそろえる。
 */
export const billThemesFormSchema = z.object({
  themeIds: z
    .preprocess(
      (value) => (value === undefined || value === "" ? [] : [value].flat()),
      z.array(z.coerce.number().int().positive()).max(50)
    )
    .transform((ids) => [...new Set(ids)]),
});
