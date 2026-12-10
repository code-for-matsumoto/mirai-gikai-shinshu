/**
 * AI による解説の下書き（#34）の値。DB の CHECK 制約（db/schema/ai-drafts.ts）と
 * TypeScript の型の両方を、ここの配列から作る。
 */
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { ExplanationSource } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";

/**
 * 下書きを作るモデル。AI_MODELS から選ぶ。
 * Claude Sonnet 5.5 にした理由: 日本語の文章と、決まった形（構造化出力）で返すことが
 * 安定していて、Opus 5.5 の半分の単価で済む。いちばん安い Haiku 5.5 は、出典との対応を
 * 1文ずつ返させると、取り違えが増えやすい。変えるときは、単価（ai-model-prices.ts）が
 * あるモデルにする。
 */
export const AI_DRAFT_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/**
 * 実行の状態。
 * - running: Workflow が動いている（出典の本文を DB に置いている）
 * - succeeded: 下書きができた
 * - failed: 失敗した（失敗の内容に、出典や下書きの本文は入れない）
 */
export const AI_DRAFT_RUN_STATUSES = [
  "running",
  "succeeded",
  "failed",
] as const;
export type AiDraftRunStatus = (typeof AI_DRAFT_RUN_STATUSES)[number];

/** 1回の実行に渡せる出典の数。 */
export const MAX_AI_DRAFT_SOURCES = 5;
/** 出典1件の本文の長さ（文字）。知事の議案説明要旨の1回分（約8,000字）が入る長さ。 */
export const MAX_AI_DRAFT_SOURCE_TEXT_LENGTH = 20_000;
/** 出典の本文の合計の長さ（文字）。1回の費用が大きくならないように。 */
export const MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH = 50_000;
/** 出典との対応で、出典から抜き出す箇所の長さの目安（プロンプトで伝える）。 */
export const AI_DRAFT_EXCERPT_LENGTH = 60;

/**
 * 下書きのもとにした出典（本文を除いた部分）。取り込むと、解説の出典になる。
 * 本文は実行の間だけ ai_draft_source_texts に置き、終わったら消す。
 */
export type AiDraftSource = ExplanationSource;

/**
 * 出典との対応の1行。解説のどの記述が、どの出典のどこに基づくか。
 * - statement: 解説の中の記述（短く）
 * - sourceNumbers: 出典の番号（1から）。番号がそろわないものは除いてある
 * - excerpt: 出典の中の、もとにした箇所の抜き出し（管理者が資料の中で探すため）
 * - excerptFound: 抜き出しが、渡した出典の本文の中に実際にあったか
 */
export type AiDraftClaim = {
  statement: string;
  sourceNumbers: number[];
  excerpt: string;
  excerptFound: boolean;
};
