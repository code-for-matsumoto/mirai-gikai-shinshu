import { z } from "zod";
import { ASSEMBLY_SESSION_KINDS } from "../types/assembly-session-values.ts";
import { isIsoDate } from "./japanese-date.ts";

/**
 * 管理画面の会期の編集フォームの検証。フォームの値は文字列で届くので、
 * 数は数に、空欄は null にする。
 * 種別・年・月は会期の名前（令和8年11月定例会）と、取り込みで会期を見分ける鍵になる。
 */

function blankToNull(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

const optionalDate = z.preprocess(
  blankToNull,
  z
    .string()
    .refine(isIsoDate, { error: "日付は 2026-11-26 の形で入れてください" })
    .nullable()
);

export const sessionEditFormSchema = z
  .object({
    kind: z.enum(ASSEMBLY_SESSION_KINDS, {
      error: "定例会か臨時会を選んでください",
    }),
    year: z.coerce
      .number({ error: "年を入れてください" })
      .int({ error: "年は整数で入れてください" })
      .min(1947, { error: "年は1947年より後にしてください" })
      .max(9999, { error: "年は9999年までにしてください" }),
    month: z.coerce
      .number({ error: "月を選んでください" })
      .int()
      .min(1, { error: "月は1〜12にしてください" })
      .max(12, { error: "月は1〜12にしてください" }),
    sessionNumber: z.preprocess(
      blankToNull,
      z.coerce
        .number({ error: "回次は数で入れてください" })
        .int({ error: "回次は整数で入れてください" })
        .min(1, { error: "回次は1以上にしてください" })
        .nullable()
    ),
    openedOn: optionalDate,
    closedOn: optionalDate,
    sourceUrl: z
      .string({ error: "出典の URL を入れてください" })
      .trim()
      .url({ error: "出典の URL を https:// から入れてください" })
      .startsWith("https://", {
        error: "出典の URL を https:// から入れてください",
      })
      .max(2000),
  })
  .superRefine((value, ctx) => {
    if (
      value.openedOn !== null &&
      value.closedOn !== null &&
      value.closedOn < value.openedOn
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["closedOn"],
        message: "閉会日は開会日と同じか、それより後にしてください",
      });
    }
  });

export type SessionEditValues = z.output<typeof sessionEditFormSchema>;
