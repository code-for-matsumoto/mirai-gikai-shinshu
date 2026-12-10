import type {
  ExplanationLevel,
  ExplanationOrigin,
  ExplanationPublishAction,
} from "../types/bill-explanation-values.ts";

/** 解説の詳しさの表示名。 */
export const EXPLANATION_LEVEL_LABELS: Record<ExplanationLevel, string> = {
  standard: "ふつう",
  detailed: "くわしく",
};

/** 解説の作り方の表示名（管理画面）。 */
export const EXPLANATION_ORIGIN_LABELS: Record<ExplanationOrigin, string> = {
  human: "人が書いた",
  ai_draft: "AI が下書きし、人が確かめて直した",
};

/** 公開の履歴の操作の表示名（管理画面）。 */
export const EXPLANATION_PUBLISH_ACTION_LABELS: Record<
  ExplanationPublishAction,
  string
> = {
  published: "公開",
  updated: "公開中の解説を更新",
  unpublished: "非公開に戻した",
};
