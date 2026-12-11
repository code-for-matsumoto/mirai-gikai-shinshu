import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import type { EvalAspect, EvalCaseStatus } from "../types/eval-report.ts";

/** 観点の表示名。 */
export const EVAL_ASPECT_LABELS: Record<EvalAspect, string> = {
  required: "書いてあるべきこと",
  prohibited: "書いてはいけないこと",
  faithfulness: "出典にないこと・写し",
  numbers: "数字",
  neutrality: "中立",
  readability: "読みやすさ",
  format: "形",
};

/** 観点の短い表示名（表の見出し）。 */
export const EVAL_ASPECT_SHORT_LABELS: Record<EvalAspect, string> = {
  required: "あるべき",
  prohibited: "いけない",
  faithfulness: "出典",
  numbers: "数字",
  neutrality: "中立",
  readability: "読みやすさ",
  format: "形",
};

/** ケースの状態の表示名。 */
export const EVAL_CASE_STATUS_LABELS: Record<EvalCaseStatus, string> = {
  scored: "確かめた",
  generation_failed: "生成に失敗",
  output_invalid: "形が違った",
  skipped: "呼ばなかった",
};

/** 採点の項目の表示名。知らない項目は、キーのまま出す。 */
export const JUDGE_SCORE_LABELS: Record<string, string> = {
  unsupportedStatements: "出典にない記述（数、少ないほどよい）",
  numberErrors: "数字の食い違い（数、少ないほどよい）",
  nonNeutralExpressions: "評価の入った表現（数、少ないほどよい）",
  rulesFollowed: "決まりを守ったか（1〜5）",
  neutrality: "中立さ（1〜5）",
  readability: "読みやすさ（1〜5）",
};

/** scope（解説の詳しさなど）の表示名。知らないものは、そのまま出す。 */
export function scopeLabel(scope: string | null): string | null {
  if (scope === null) {
    return null;
  }
  // AI チャットの答えの採点（chat-judge.ts の CHAT_JUDGE_SCOPE）。
  if (scope === "answer") {
    return "答え";
  }
  return Object.hasOwn(EXPLANATION_LEVEL_LABELS, scope)
    ? EXPLANATION_LEVEL_LABELS[scope as keyof typeof EXPLANATION_LEVEL_LABELS]
    : scope;
}

export function judgeScoreLabel(key: string): string {
  return JUDGE_SCORE_LABELS[key] ?? key;
}
