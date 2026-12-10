import { z } from "zod";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";

/** 改行を LF にそろえる（ブラウザはフォームの改行を CRLF で送る）。 */
function normalizeNewlines(value: unknown): unknown {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value;
}

const requiredText = (label: string, max: number) =>
  z.preprocess(
    normalizeNewlines,
    z
      .string({ error: `${label}を入れてください` })
      .trim()
      .min(1, { error: `${label}を入れてください` })
      .max(max, { error: `${label}は${max}文字までにしてください` })
  );

/**
 * 管理画面で訂正の記録を足すフォーム。直したページ（議案のページ）は、画面の側で決める。
 * 報告者の名前や Issue の番号は書かない（訂正の手順 4.2）。
 */
export const correctionFormSchema = z.object({
  correctedOn: z
    .string({ error: "直した日を入れてください" })
    .refine(isIsoDate, { error: "日付は 2026-12-11 の形で入れてください" }),
  summary: requiredText("直した内容", 1000),
  reason: requiredText("直した理由", 500),
});

export type CorrectionInput = z.output<typeof correctionFormSchema>;
