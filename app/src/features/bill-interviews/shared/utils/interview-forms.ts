import { z } from "zod";
import {
  MAX_INTERVIEW_GOAL_LENGTH,
  MAX_INTERVIEW_PILLAR_LENGTH,
  MAX_INTERVIEW_PILLARS,
  MIN_INTERVIEW_PILLARS,
} from "./interview-settings.ts";
import { INTERVIEW_REVIEW_STATUSES } from "../types/interview-values.ts";

/*
 * 管理画面の AI インタビューのフォームの検証。フォームの値は文字列で届く。
 */

/** 文字列を整える（改行を LF に、前後の空白を外す）。 */
function clean(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

/** 質問の柱の欄（pillars[]）。空の欄は外す。1つだけ送られても配列にそろえる。 */
const pillarsField = z
  .preprocess(
    (value) =>
      (value === undefined ? [] : [value].flat())
        .map(clean)
        // 柱は1行の文にする（改行は空白にする）。
        .map((pillar) => pillar.replace(/\s*\n\s*/g, " "))
        .filter((pillar) => pillar !== ""),
    z
      .array(
        z.string().max(MAX_INTERVIEW_PILLAR_LENGTH, {
          error: `質問の柱は、1つ${MAX_INTERVIEW_PILLAR_LENGTH}文字までにしてください`,
        })
      )
      .max(MAX_INTERVIEW_PILLARS, {
        error: `質問の柱は${MAX_INTERVIEW_PILLARS}つまでにしてください`,
      })
  )
  .transform((pillars) => [...new Set(pillars)]);

/** 聞きたいことと質問の柱を保存するフォーム。保存だけなら、柱は3つより少なくてよい。 */
export const interviewSettingsFormSchema = z.object({
  goal: z.preprocess(
    clean,
    z.string().max(MAX_INTERVIEW_GOAL_LENGTH, {
      error: `聞きたいことは${MAX_INTERVIEW_GOAL_LENGTH}文字までにしてください`,
    })
  ),
  pillars: pillarsField,
});
export type InterviewSettingsValues = z.output<
  typeof interviewSettingsFormSchema
>;

/** 開くための条件が足りないところ（欄の名前 → 決まった文）。足りていれば空。 */
export function findOpenBlockers(settings: {
  goal: string;
  pillars: readonly string[];
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (settings.goal.trim() === "") {
    errors.goal = "開く前に、聞きたいことを書いて保存してください";
  }
  if (
    settings.pillars.length < MIN_INTERVIEW_PILLARS ||
    settings.pillars.length > MAX_INTERVIEW_PILLARS
  ) {
    errors.pillars = `開く前に、質問の柱を${MIN_INTERVIEW_PILLARS}〜${MAX_INTERVIEW_PILLARS}つ書いて保存してください`;
  }
  return errors;
}

/** 新しくインタビューを設定する議案を選ぶフォーム。 */
export const interviewCreateFormSchema = z.object({
  billId: z.coerce
    .number({ error: "議案を選んでください" })
    .int({ error: "議案を選んでください" })
    .positive({ error: "議案を選んでください" }),
});

/** 回答の判断（含める／含めない）。 */
export const interviewReviewFormSchema = z.object({
  decision: z.enum(["included", "excluded"], {
    error: "含めるか、含めないかを選んでください",
  }),
});

/** 回答の一覧の絞り込み（管理画面のインタビューの画面のクエリ）。既定は確認待ち。 */
export const interviewResponseQuerySchema = z.object({
  review: z
    .enum([...INTERVIEW_REVIEW_STATUSES, "all"])
    .catch("pending")
    .default("pending"),
  page: z.coerce.number().int().positive().catch(1).default(1),
});
export type InterviewResponseReviewFilter = z.output<
  typeof interviewResponseQuerySchema
>["review"];
