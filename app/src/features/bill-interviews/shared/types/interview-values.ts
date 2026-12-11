import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";

/*
 * AI インタビュー（#88）の列が取りうる値と、使うモデル。
 * DB の CHECK 制約（db/schema/interviews.ts）と TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 */

/**
 * 対話（1問ずつの質問と要約）と、「送る」のあとの AI の確認に使うモデル（AI_MODELS から選ぶ）。
 * Claude Haiku 5.5 にした理由: 材料（議案の情報と公開している解説）は1議案分で短く、
 * 1回に1つ短い質問を書く・短く要約する・印を付けるだけの仕事なので、速くて単価の低い
 * モデルで足りる。だれでも使える公開の機能で、1日の費用に上限を設けるため（AI チャットと同じ）。
 */
export const INTERVIEW_MODEL = "claude-haiku-5-5" satisfies AiModelId;

/**
 * 質問の柱の案を作るモデル。管理者が起動し、1つのインタビューに数回しか呼ばないので、
 * 質のよいもの（解説の下書きと同じ Claude Sonnet 5.5）にする。
 */
export const INTERVIEW_PILLAR_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/**
 * インタビューの状態（議案ごと）。既定は閉じている（2026-12-11 に運営者が決めた）。
 * - closed: 受け付けていない（公開ページに入口を出さない）
 * - open: 受け付けている（公開している議案で、公開している解説があるときだけ開ける）
 */
export const INTERVIEW_STATUSES = ["closed", "open"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

/**
 * 参加者が選べる「立場」（任意）。議案への賛否ではなく、議案とのかかわり方をたずねる
 * （賛否を促さないため）。選ばないときは空。
 */
export const INTERVIEW_STANCES = [
  "directly_affected",
  "professional",
  "resident",
  "other",
] as const;
export type InterviewStance = (typeof INTERVIEW_STANCES)[number];

/**
 * 管理者の判断。レポート（#89）の材料にするのは included だけ。
 * - pending: 確認待ち（送られた直後）
 * - included: レポートに含める
 * - excluded: レポートに含めない
 */
export const INTERVIEW_REVIEW_STATUSES = [
  "pending",
  "included",
  "excluded",
] as const;
export type InterviewReviewStatus = (typeof INTERVIEW_REVIEW_STATUSES)[number];

/**
 * 「送る」のあとの AI の確認の状態。
 * - pending: まだ（送った直後。確認を待っている、または途中で止まった）
 * - done: 確認した（印があれば ai_flags に入る）
 * - failed: 確認できなかった（キーがない・呼び出しの失敗。管理者がやり直せる）
 */
export const INTERVIEW_AI_CHECK_STATUSES = [
  "pending",
  "done",
  "failed",
] as const;
export type InterviewAiCheckStatus =
  (typeof INTERVIEW_AI_CHECK_STATUSES)[number];

/**
 * AI が付ける印（疑い）。印は判断の手がかりで、含めるかどうかは管理者が決める。
 * - personal_info: 名前・住所・連絡先など、個人が分かることが書かれていそう
 * - abuse: 人や団体への誹謗中傷・攻撃的な言葉がありそう
 * - off_topic: 議案と関係のない内容が中心になっていそう
 */
export const INTERVIEW_AI_FLAGS = [
  "personal_info",
  "abuse",
  "off_topic",
] as const;
export type InterviewAiFlag = (typeof INTERVIEW_AI_FLAGS)[number];

/** 対話の1つの発言の、話し手。 */
export const INTERVIEW_TURN_ROLES = ["interviewer", "participant"] as const;
export type InterviewTurnRole = (typeof INTERVIEW_TURN_ROLES)[number];

/**
 * 使った量の記録（interview_requests）の種類。本文は持たない。
 * - question: 対話の次の質問を AI に作らせた
 * - summary: 対話の要約を AI に作らせた
 * - submit: 回答を受け付けた（LLM は呼ばない。回数の上限を数えるため）
 * - moderation: 「送る」のあとの AI の確認
 * - pillar_suggestion: 管理者が、質問の柱の案を AI に作らせた
 */
export const INTERVIEW_REQUEST_KINDS = [
  "question",
  "summary",
  "submit",
  "moderation",
  "pillar_suggestion",
] as const;
export type InterviewRequestKind = (typeof INTERVIEW_REQUEST_KINDS)[number];

/**
 * 使った量の記録の結果。
 * - running: 呼び出している（終わりを記録できなかったものも、これのまま残る）
 * - succeeded: 終えた
 * - failed: 失敗した（error_kind にエラーの種類。本文やプロバイダの文言は入れない）
 */
export const INTERVIEW_REQUEST_OUTCOMES = [
  "running",
  "succeeded",
  "failed",
] as const;
export type InterviewRequestOutcome =
  (typeof INTERVIEW_REQUEST_OUTCOMES)[number];
