import { z } from "zod";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { PUBLISH_CHECKLIST } from "../data/publish-checklist.ts";
import {
  EXPLANATION_LEVELS,
  EXPLANATION_ORIGINS,
  type ExplanationSource,
  MAX_EXPLANATION_SOURCES,
} from "../types/bill-explanation-values.ts";
import { MAX_EXPLANATION_BODY_LENGTH } from "./explanation-markdown.ts";

/*
 * 管理画面の解説のフォームの検証。フォームの値は文字列で届く
 * （画面の JavaScript から送ったときも同じ）。
 */

/** URL の `[level]` を読む。 */
export const explanationLevelSchema = z.enum(EXPLANATION_LEVELS);

export const MAX_HEADLINE_LENGTH = 80;
export const MAX_SUMMARY_LENGTH = 400;

function blankToNull(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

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

const httpsUrl = (label: string) =>
  z
    .string()
    .trim()
    .url({ error: `${label}を https:// から入れてください` })
    .startsWith("https://", {
      error: `${label}を https:// から入れてください`,
    })
    .max(2000, { error: `${label}は2000文字までにしてください` });

const sourceRowSchema = z.object({
  title: z.preprocess(blankToNull, z.string().trim().max(200).nullable()),
  publisher: z.preprocess(blankToNull, z.string().trim().max(100).nullable()),
  url: z.preprocess(blankToNull, httpsUrl("資料の URL").nullable()),
  pageUrl: z.preprocess(
    blankToNull,
    httpsUrl("載っているページの URL").nullable()
  ),
  checkedOn: z.preprocess(
    blankToNull,
    z
      .string()
      .refine(isIsoDate, { error: "日付は 2026-12-11 の形で入れてください" })
      .nullable()
  ),
});

type SourceRow = z.output<typeof sourceRowSchema>;

function isBlankSourceRow(row: SourceRow): boolean {
  return (
    row.title === null &&
    row.publisher === null &&
    row.url === null &&
    row.pageUrl === null &&
    row.checkedOn === null
  );
}

/** 解説の書きかけの版を保存するフォーム。出典は、すべて空の行を無視する。 */
export const explanationEditFormSchema = z
  .object({
    headline: requiredText("見出し", MAX_HEADLINE_LENGTH),
    summary: requiredText("要約", MAX_SUMMARY_LENGTH),
    body: requiredText("本文", MAX_EXPLANATION_BODY_LENGTH),
    origin: z.enum(EXPLANATION_ORIGINS, {
      error: "どう作ったかを選んでください",
    }),
    sources: z
      .array(sourceRowSchema)
      .max(MAX_EXPLANATION_SOURCES, {
        error: `出典は${MAX_EXPLANATION_SOURCES}件までにしてください`,
      })
      .default([]),
  })
  .superRefine(({ sources }, ctx) => {
    sources.forEach((row, index) => {
      if (isBlankSourceRow(row)) {
        return;
      }
      const missing: [keyof SourceRow, string][] = [
        ["title", "資料の名前を入れてください"],
        ["publisher", "出した者を入れてください"],
        ["url", "資料の URL を入れてください"],
        ["checkedOn", "確かめた日を入れてください"],
      ];
      for (const [field, message] of missing) {
        if (row[field] === null) {
          ctx.addIssue({
            code: "custom",
            path: ["sources", index, field],
            message,
          });
        }
      }
    });
  })
  .transform((value) => ({
    ...value,
    sources: value.sources
      .filter((row) => !isBlankSourceRow(row))
      .map(
        (row): ExplanationSource => ({
          title: row.title as string,
          publisher: row.publisher as string,
          url: row.url as string,
          pageUrl: row.pageUrl,
          checkedOn: row.checkedOn as string,
        })
      ),
  }));

export type ExplanationEditInput = z.output<typeof explanationEditFormSchema>;

const CHECKLIST_NUMBERS = PUBLISH_CHECKLIST.map((item) => String(item.number));

/**
 * 公開（更新）のフォーム。公開の前に確かめる項目のすべてにチェックしていること。
 * checkedRevision は、確かめた書きかけの版の版数。確かめているあいだに
 * ほかの人が保存していたら、公開しない（確かめていない版を公開しないため）。
 */
export const explanationPublishFormSchema = z.object({
  checkedRevision: z.coerce
    .number({ error: "画面を読み込み直してください" })
    .int()
    .positive({ error: "画面を読み込み直してください" }),
  checklist: z
    .preprocess(
      (value) =>
        value === undefined ? [] : Array.isArray(value) ? value : [value],
      z.array(z.string())
    )
    .refine(
      (checked) =>
        CHECKLIST_NUMBERS.every((number) => checked.includes(number)),
      { error: "公開の前に確かめる項目の、すべてにチェックしてください" }
    ),
});
