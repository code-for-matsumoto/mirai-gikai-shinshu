import { z } from "zod";

/** 一度に選べる数の上限（1会期の議案は多くても百数十件）。 */
export const MAX_SELECTION = 500;

/**
 * 一覧でチェックした ID の一覧（`ids[]` の名前で送る）の検証。
 * フォームでは文字列の配列で届くので、数にする。重なりは除く。
 */
export function idSelectionSchema(emptyMessage: string) {
  return z.object({
    ids: z
      .array(
        z.coerce
          .number({ error: "選んだものを読めませんでした" })
          .int()
          .positive(),
        { error: emptyMessage }
      )
      .min(1, { error: emptyMessage })
      .max(MAX_SELECTION, {
        error: `一度に選べるのは${MAX_SELECTION}件までです`,
      })
      .transform((ids) => [...new Set(ids)]),
  });
}

/** 1つの ID（`id` の名前で送る）の検証。 */
export const singleIdSchema = z.object({
  id: z.coerce.number({ error: "対象を読めませんでした" }).int().positive(),
});

/** 会期の ID（`sessionId` の名前で送る）の検証。 */
export const sessionIdSchema = z.object({
  sessionId: z.coerce
    .number({ error: "会期を読めませんでした" })
    .int()
    .positive(),
});
