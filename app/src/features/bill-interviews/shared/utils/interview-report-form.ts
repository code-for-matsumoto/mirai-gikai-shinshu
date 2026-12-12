import { z } from "zod";
import { INTERVIEW_REPORT_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { checklistFieldSchema } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  INTERVIEW_REPORT_PREVALENCES,
  type InterviewReportContent,
  MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH,
  MAX_INTERVIEW_REPORT_LIST_ITEMS,
  MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH,
  MAX_INTERVIEW_REPORT_THEMES,
} from "../types/interview-report-values.ts";

/*
 * 管理画面の、AI インタビューのレポートのフォームの検証。フォームの値は文字列で届く
 * （画面の JavaScript から送ったときも同じ）。
 * - 書きかけの版を保存する（全体のまとめ・主な声・分かれた点・読むときの注意と、見ていた版数）
 * - 公開する（確かめる項目と、確かめた版数）
 */

/** 改行を LF にそろえ、前後の空白を外す。 */
function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

const revisionField = z.coerce
  .number({ error: "画面を読み込み直してください" })
  .int()
  .positive({ error: "画面を読み込み直してください" });

/** 1行に1つの欄（分かれた点・読むときの注意）。空の行は外す。 */
function lineListField(name: string) {
  return z.preprocess(
    (value) =>
      clean(value)
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line !== ""),
    z
      .array(
        z.string().max(MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH, {
          error: `${name}は、1つ${MAX_INTERVIEW_REPORT_LIST_ITEM_LENGTH}文字までにしてください`,
        })
      )
      .max(MAX_INTERVIEW_REPORT_LIST_ITEMS, {
        error: `${name}は${MAX_INTERVIEW_REPORT_LIST_ITEMS}つまでにしてください（1行に1つ）`,
      })
  );
}

const themeRowSchema = z.object({
  title: z.preprocess(clean, z.string()),
  prevalence: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(INTERVIEW_REPORT_PREVALENCES).optional()
  ),
  body: z.preprocess(clean, z.string()),
});

type ThemeRow = z.output<typeof themeRowSchema>;

function isBlankTheme(row: ThemeRow): boolean {
  return row.title === "" && row.body === "";
}

/**
 * レポートの書きかけの版を保存するフォーム。
 * - 全体のまとめは必ず書く
 * - 主な声は、見出しと中身の両方が空の行を無視する。1つ以上、上限まで
 * - 分かれた点と読むときの注意は、1行に1つ（空でもよい）
 * checkedRevision は、直し始めたときの版数（そのあいだに AI が作り直した・ほかの人が
 * 保存したときは、保存しない）。
 */
export const interviewReportEditFormSchema = z
  .object({
    checkedRevision: revisionField,
    overview: z.preprocess(
      clean,
      z
        .string()
        .min(1, { error: "全体のまとめを書いてください" })
        .max(MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH, {
          error: `全体のまとめは${MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH}文字までにしてください`,
        })
    ),
    themes: z
      .array(themeRowSchema)
      .max(MAX_INTERVIEW_REPORT_THEMES + 2)
      .default([]),
    divergences: lineListField("分かれた点"),
    notes: lineListField("読むときの注意"),
  })
  .superRefine(({ themes }, ctx) => {
    const filled = themes.filter((row) => !isBlankTheme(row));
    if (filled.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["themes"],
        message: "主な声を1つ以上書いてください",
      });
    }
    if (filled.length > MAX_INTERVIEW_REPORT_THEMES) {
      ctx.addIssue({
        code: "custom",
        path: ["themes"],
        message: `主な声は${MAX_INTERVIEW_REPORT_THEMES}つまでにしてください`,
      });
    }
    themes.forEach((row, index) => {
      if (isBlankTheme(row)) {
        return;
      }
      const label = `主な声${index + 1}`;
      if (row.title === "") {
        ctx.addIssue({
          code: "custom",
          path: ["themes", index, "title"],
          message: `${label}の見出しを書いてください`,
        });
      } else if (
        [...row.title].length > MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["themes", index, "title"],
          message: `${label}の見出しは${MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH}文字までにしてください`,
        });
      }
      if (row.body === "") {
        ctx.addIssue({
          code: "custom",
          path: ["themes", index, "body"],
          message: `${label}の中身を書いてください`,
        });
      } else if (
        [...row.body].length > MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["themes", index, "body"],
          message: `${label}の中身は${MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH}文字までにしてください`,
        });
      }
      if (row.prevalence === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["themes", index, "prevalence"],
          message: `${label}の多さを選んでください`,
        });
      }
    });
  })
  .transform(
    ({
      checkedRevision,
      overview,
      themes,
      divergences,
      notes,
    }): { checkedRevision: number; content: InterviewReportContent } => ({
      checkedRevision,
      content: {
        overview,
        themes: themes
          .filter((row) => !isBlankTheme(row))
          .map((row) => ({
            title: row.title,
            prevalence: row.prevalence ?? "some",
            body: row.body,
          })),
        divergences,
        notes,
      },
    })
  );

export type InterviewReportEditInput = z.output<
  typeof interviewReportEditFormSchema
>;

/**
 * 公開（更新）のフォーム。確かめる項目のすべてにチェックしていること。
 * checkedRevision は、確かめた書きかけの版の版数。
 */
export const interviewReportPublishFormSchema = z.object({
  checkedRevision: revisionField,
  checklist: checklistFieldSchema(INTERVIEW_REPORT_PUBLISH_CHECKLIST),
});
