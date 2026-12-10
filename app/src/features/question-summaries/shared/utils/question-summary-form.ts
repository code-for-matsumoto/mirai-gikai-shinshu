import { z } from "zod";
import { isIsoDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { PublishChecklistItem } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { checklistFieldSchema } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import {
  MAX_MINUTES_TEXT_LENGTH,
  MAX_QUESTION_SUMMARY_ANSWER_LENGTH,
  MAX_QUESTION_SUMMARY_ANSWERS,
  MAX_QUESTION_SUMMARY_HEADING_LENGTH,
  MAX_QUESTION_SUMMARY_ITEMS,
  MAX_QUESTION_SUMMARY_QUESTION_LENGTH,
  MAX_QUESTION_SUMMARY_RESPONDER_LENGTH,
  type MinutesSource,
  QUESTION_SUMMARY_ORIGINS,
  type QuestionSummaryItem,
} from "../types/question-summary-values.ts";

/*
 * 管理画面の質問の要約のフォームの検証。フォームの値は文字列で届く
 * （画面の JavaScript から送ったときも同じ）。
 * - 書きかけの版を保存する（会議録の出典と項目）
 * - 公開する（確かめる項目と、確かめた版数）
 * - AI に下書きを作らせる（会議録の出典と、貼った本文）
 * - AI の下書きを取り込む
 */

/** 会議録の PDF のページ番号の上限（1つの会議録は100ページほど。全体版でも数千まで）。 */
const MAX_PDF_PAGE = 5000;
/** 会議録の名前の長さ（文字）。 */
const MAX_MINUTES_TITLE_LENGTH = 200;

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

const optionalText = (label: string, max: number) =>
  z.preprocess(
    (value) => blankToNull(normalizeNewlines(value)),
    z
      .string()
      .trim()
      .max(max, { error: `${label}は${max}文字までにしてください` })
      .nullable()
  );

const httpsUrl = (label: string) =>
  z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .url({ error: `${label}を https:// から入れてください` })
      .startsWith("https://", {
        error: `${label}を https:// から入れてください`,
      })
      .max(2000, { error: `${label}は2000文字までにしてください` })
      .nullable()
  );

const pdfPage = z.preprocess(
  blankToNull,
  z.coerce
    .number({ error: "ページは数字で入れてください" })
    .int({ error: "ページは数字で入れてください" })
    .min(1, { error: "ページは1から入れてください" })
    .max(MAX_PDF_PAGE, { error: `ページは${MAX_PDF_PAGE}までにしてください` })
    .nullable()
);

/** 会議録の出典の欄（すべて空なら「まだ入れていない」）。 */
const minutesSourceRowSchema = z.object({
  title: optionalText("会議録の名前", MAX_MINUTES_TITLE_LENGTH),
  url: httpsUrl("会議録の PDF の URL"),
  pageUrl: httpsUrl("PDF が載っているページの URL"),
  pdfPageFrom: pdfPage,
  pdfPageTo: pdfPage,
  checkedOn: z.preprocess(
    blankToNull,
    z
      .string()
      .refine(isIsoDate, { error: "日付は 2026-12-11 の形で入れてください" })
      .nullable()
  ),
});

type MinutesSourceRow = z.output<typeof minutesSourceRowSchema>;

function isBlankSourceRow(row: MinutesSourceRow): boolean {
  return Object.values(row).every((value) => value === null);
}

/** 出典の欄で、足りないものと、ページの範囲の誤りを ctx に足す。 */
function checkSourceRow(
  row: MinutesSourceRow,
  ctx: z.RefinementCtx,
  path: (string | number)[]
): void {
  const missing: [keyof MinutesSourceRow, string][] = [
    ["title", "会議録の名前を入れてください"],
    ["url", "会議録の PDF の URL を入れてください"],
    ["pageUrl", "PDF が載っているページの URL を入れてください"],
    ["pdfPageFrom", "PDF のページ（はじめ）を入れてください"],
    ["pdfPageTo", "PDF のページ（おわり）を入れてください"],
    ["checkedOn", "確かめた日を入れてください"],
  ];
  for (const [field, message] of missing) {
    if (row[field] === null) {
      ctx.addIssue({ code: "custom", path: [...path, field], message });
    }
  }
  if (
    row.pdfPageFrom !== null &&
    row.pdfPageTo !== null &&
    row.pdfPageFrom > row.pdfPageTo
  ) {
    ctx.addIssue({
      code: "custom",
      path: [...path, "pdfPageTo"],
      message: "おわりのページは、はじめのページと同じか、あとにしてください",
    });
  }
}

function toMinutesSource(row: MinutesSourceRow): MinutesSource {
  return {
    title: row.title as string,
    url: row.url as string,
    pageUrl: row.pageUrl as string,
    pdfPageFrom: row.pdfPageFrom as number,
    pdfPageTo: row.pdfPageTo as number,
    checkedOn: row.checkedOn as string,
  };
}

const answerRowSchema = z.object({
  responder: optionalText("答えた人", MAX_QUESTION_SUMMARY_RESPONDER_LENGTH),
  answer: optionalText("答え", MAX_QUESTION_SUMMARY_ANSWER_LENGTH),
});

const itemRowSchema = z.object({
  heading: optionalText("見出し", MAX_QUESTION_SUMMARY_HEADING_LENGTH),
  noticeTopic: optionalText("発言通告の項目", 300),
  question: optionalText("何を聞いたか", MAX_QUESTION_SUMMARY_QUESTION_LENGTH),
  answers: z
    .array(answerRowSchema)
    .max(MAX_QUESTION_SUMMARY_ANSWERS, {
      error: `答えは${MAX_QUESTION_SUMMARY_ANSWERS}件までにしてください`,
    })
    .default([]),
});

type ItemRow = z.output<typeof itemRowSchema>;
type AnswerRow = z.output<typeof answerRowSchema>;

function isBlankAnswer(row: AnswerRow): boolean {
  return row.responder === null && row.answer === null;
}

function isBlankItem(row: ItemRow): boolean {
  return (
    row.heading === null &&
    row.question === null &&
    row.answers.every(isBlankAnswer)
  );
}

/**
 * 要約の書きかけの版を保存するフォーム。
 * - 会議録の出典は、まだ入れなくてよい（すべて空なら null）。入れるなら、すべての欄を入れる
 * - 項目は、見出し・何を聞いたか・答えがすべて空の行を無視する
 * - 答えは、答えた人と答えのどちらも空の行を無視する。どちらかだけなら誤り
 * - 発言通告の項目は、選ばなければ null（どの通告の項目にも結びつけない）
 */
export const questionSummaryEditFormSchema = z
  .object({
    source: minutesSourceRowSchema.default({
      title: null,
      url: null,
      pageUrl: null,
      pdfPageFrom: null,
      pdfPageTo: null,
      checkedOn: null,
    }),
    origin: z.enum(QUESTION_SUMMARY_ORIGINS, {
      error: "どう作ったかを選んでください",
    }),
    items: z
      .array(itemRowSchema)
      .max(MAX_QUESTION_SUMMARY_ITEMS + 1, {
        error: `項目は${MAX_QUESTION_SUMMARY_ITEMS}件までにしてください`,
      })
      .default([]),
  })
  .superRefine(({ source, items }, ctx) => {
    if (!isBlankSourceRow(source)) {
      checkSourceRow(source, ctx, ["source"]);
    }
    const filled = items.filter((row) => !isBlankItem(row));
    if (filled.length > MAX_QUESTION_SUMMARY_ITEMS) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: `項目は${MAX_QUESTION_SUMMARY_ITEMS}件までにしてください`,
      });
    }
    items.forEach((row, index) => {
      if (isBlankItem(row)) {
        return;
      }
      if (row.heading === null) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "heading"],
          message: "見出しを入れてください",
        });
      }
      if (row.question === null) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "question"],
          message: "何を聞いたかを入れてください",
        });
      }
      row.answers.forEach((answer, answerIndex) => {
        if (isBlankAnswer(answer)) {
          return;
        }
        if (answer.responder === null) {
          ctx.addIssue({
            code: "custom",
            path: ["items", index, "answers", answerIndex, "responder"],
            message: "答えた人（役職）を入れてください",
          });
        }
        if (answer.answer === null) {
          ctx.addIssue({
            code: "custom",
            path: ["items", index, "answers", answerIndex, "answer"],
            message: "どう答えたかを入れてください",
          });
        }
      });
    });
  })
  .transform(({ source, origin, items }) => ({
    origin,
    source: isBlankSourceRow(source) ? null : toMinutesSource(source),
    items: items
      .filter((row) => !isBlankItem(row))
      .map(
        (row): QuestionSummaryItem => ({
          heading: row.heading as string,
          noticeTopic: row.noticeTopic,
          question: row.question as string,
          answers: row.answers
            .filter((answer) => !isBlankAnswer(answer))
            .map((answer) => ({
              responder: answer.responder as string,
              answer: answer.answer as string,
            })),
        })
      ),
  }));

export type QuestionSummaryEditInput = z.output<
  typeof questionSummaryEditFormSchema
>;

/**
 * 公開（更新）のフォーム。確かめる項目のすべてにチェックしていること。
 * checkedRevision は、確かめた書きかけの版の版数（確かめているあいだにほかの人が
 * 保存していたら、公開しない）。
 */
export function questionSummaryPublishFormSchema(
  checklist: readonly PublishChecklistItem[]
) {
  return z.object({
    checkedRevision: z.coerce
      .number({ error: "画面を読み込み直してください" })
      .int()
      .positive({ error: "画面を読み込み直してください" }),
    checklist: checklistFieldSchema(checklist),
  });
}

/**
 * 「AI に要約の下書きを作らせる」フォーム。会議録の出典（すべての欄）と、管理者が会議録の
 * PDF から写して貼った、その議員の質問と答弁の部分。本文は下書きを作る間だけ使い、公開しない。
 */
export const questionSummaryAiStartFormSchema = z
  .object({
    source: minutesSourceRowSchema,
    text: z.preprocess(
      (value) => blankToNull(normalizeNewlines(value)),
      z
        .string()
        .trim()
        .max(MAX_MINUTES_TEXT_LENGTH, {
          error: `会議録の本文は${MAX_MINUTES_TEXT_LENGTH.toLocaleString("ja-JP")}文字までにしてください（その議員の質問と答弁の部分だけを貼ってください）`,
        })
        .nullable()
    ),
  })
  .superRefine(({ source, text }, ctx) => {
    checkSourceRow(source, ctx, ["source"]);
    if (text === null) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: "会議録の本文を貼ってください",
      });
    }
  })
  .transform(({ source, text }) => ({
    source: toMinutesSource(source),
    text: text as string,
  }));

export type QuestionSummaryAiStartInput = z.output<
  typeof questionSummaryAiStartFormSchema
>;

/** AI の下書きを要約に取り込むフォーム。checkedRevision は、取り込む前に見た版数。 */
export const questionSummaryAiImportFormSchema = z.object({
  draftId: z.coerce
    .number({ error: "画面を読み込み直してください" })
    .int()
    .positive({ error: "画面を読み込み直してください" }),
  checkedRevision: z.coerce
    .number({ error: "画面を読み込み直してください" })
    .int()
    .positive({ error: "画面を読み込み直してください" }),
});
