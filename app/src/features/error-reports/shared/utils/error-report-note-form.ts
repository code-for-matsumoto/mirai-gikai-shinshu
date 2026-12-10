import { z } from "zod";
import { MAX_REPORT_NOTE_LENGTH } from "./error-report-settings.ts";

/** 改行を LF にそろえる（ブラウザはフォームの改行を CRLF で送る）。 */
function normalizeNewlines(value: unknown): unknown {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value;
}

/**
 * 管理画面で、報告にメモを書くフォーム。空にするとメモを消す（null）。
 * メモは公開しない。報告者を特定できることは書かない。
 */
export const errorReportNoteFormSchema = z.object({
  note: z.preprocess(
    (value) => normalizeNewlines(value ?? ""),
    z
      .string()
      .trim()
      .max(MAX_REPORT_NOTE_LENGTH, {
        error: `メモは${MAX_REPORT_NOTE_LENGTH}文字までにしてください`,
      })
      .transform((value) => (value === "" ? null : value))
  ),
});
