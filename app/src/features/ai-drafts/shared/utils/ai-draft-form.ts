import { z } from "zod";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  type AiDraftSource,
  MAX_AI_DRAFT_SOURCE_TEXT_LENGTH,
  MAX_AI_DRAFT_SOURCES,
  MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH,
} from "../types/ai-draft-values.ts";

/*
 * 管理画面の「AI に下書きを作らせる」フォームの検証。
 * 出典ごとに、名前・出した者・URL・確かめた日（解説の出典になる）と、本文（貼った文）を受け取る。
 * 本文は下書きを作る間だけ使い、公開しない。
 */

function blankToNull(value: unknown): unknown {
  if (value === undefined) {
    return null;
  }
  return typeof value === "string" && value.trim() === "" ? null : value;
}

const httpsUrl = (label: string) =>
  z
    .string()
    .trim()
    .url({ error: `${label}を https:// から入れてください` })
    .startsWith("https://", {
      error: `${label}を https:// から入れてください`,
    })
    .max(2000, { error: `${label}は2000文字までにしてください` });

type SourceLimits = {
  maxSources: number;
  maxTextLength: number;
  maxTotalLength: number;
  /** 合計の長さを超えたときの、知らせの後ろに付ける文（「議案に関わる部分だけを貼ってください」など）。 */
  totalHint: string;
};

function sourceRowSchema(maxTextLength: number) {
  return z.object({
    title: z.preprocess(
      blankToNull,
      z
        .string()
        .trim()
        .max(200, { error: "資料の名前は200文字までにしてください" })
        .nullable()
    ),
    publisher: z.preprocess(
      blankToNull,
      z
        .string()
        .trim()
        .max(100, { error: "出した者は100文字までにしてください" })
        .nullable()
    ),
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
    text: z.preprocess(
      (value) =>
        typeof value === "string"
          ? blankToNull(value.replace(/\r\n?/g, "\n"))
          : blankToNull(value),
      z
        .string()
        .trim()
        .max(maxTextLength, {
          error: `本文は1件${maxTextLength.toLocaleString("ja-JP")}文字までにしてください`,
        })
        .nullable()
    ),
  });
}

type SourceRow = z.output<ReturnType<typeof sourceRowSchema>>;

function isBlankRow(row: SourceRow): boolean {
  return Object.values(row).every((value) => value === null);
}

export type AiDraftSourceInput = { source: AiDraftSource; text: string };

/**
 * 出典（資料）の行の一覧の検証。すべて空の行は無視する。1件以上入れ、入れた行は
 * 名前・出した者・URL・確かめた日・本文がそろっていること。本文の長さを、1件と合計で縛る。
 */
export function aiDraftSourcesSchema(limits: SourceLimits) {
  return z
    .array(sourceRowSchema(limits.maxTextLength))
    .max(limits.maxSources, {
      error: `出典は${limits.maxSources}件までにしてください`,
    })
    .default([])
    .superRefine((sources, ctx) => {
      const filled = sources.filter((row) => !isBlankRow(row));
      if (filled.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: [],
          message: "出典を1件以上入れてください",
        });
        return;
      }
      sources.forEach((row, index) => {
        if (isBlankRow(row)) {
          return;
        }
        const missing: [keyof SourceRow, string][] = [
          ["title", "資料の名前を入れてください"],
          ["publisher", "出した者を入れてください"],
          ["url", "資料の URL を入れてください"],
          ["checkedOn", "確かめた日を入れてください"],
          ["text", "資料の本文を貼ってください"],
        ];
        for (const [field, message] of missing) {
          if (row[field] === null) {
            ctx.addIssue({
              code: "custom",
              path: [index, field],
              message,
            });
          }
        }
      });
      const total = filled.reduce(
        (sum, row) => sum + (row.text?.length ?? 0),
        0
      );
      if (total > limits.maxTotalLength) {
        ctx.addIssue({
          code: "custom",
          path: [],
          message: `本文は合わせて${limits.maxTotalLength.toLocaleString("ja-JP")}文字までにしてください（${limits.totalHint}）`,
        });
      }
    })
    .transform((sources): AiDraftSourceInput[] =>
      sources
        .filter((row) => !isBlankRow(row))
        .map((row) => ({
          source: {
            title: row.title as string,
            publisher: row.publisher as string,
            url: row.url as string,
            pageUrl: row.pageUrl,
            checkedOn: row.checkedOn as string,
          },
          text: row.text as string,
        }))
    );
}

/** 「AI に下書きを作らせる」フォーム（1議案ずつ）。すべて空の行は無視する。 */
export const aiDraftStartFormSchema = z.object({
  sources: aiDraftSourcesSchema({
    maxSources: MAX_AI_DRAFT_SOURCES,
    maxTextLength: MAX_AI_DRAFT_SOURCE_TEXT_LENGTH,
    maxTotalLength: MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH,
    totalHint: "議案に関わる部分だけを貼ってください",
  }),
});

export type AiDraftStartInput = z.output<typeof aiDraftStartFormSchema>;

/**
 * AI の下書きを解説に取り込むフォーム。checkedRevision は、取り込む前に見た解説の
 * 版数（まだ解説がなければ 0）。見ている間にほかの人が保存していたら、取り込まない。
 */
export const aiDraftImportFormSchema = z.object({
  draftId: z.coerce
    .number({ error: "画面を読み込み直してください" })
    .int()
    .positive({ error: "画面を読み込み直してください" }),
  checkedRevision: z.coerce
    .number({ error: "画面を読み込み直してください" })
    .int()
    .min(0, { error: "画面を読み込み直してください" }),
});
