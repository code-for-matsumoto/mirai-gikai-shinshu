import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";

/*
 * 議案についての AI チャット（#36）の列が取りうる値と、使うモデル。
 * DB の CHECK 制約（db/schema/bill-chat.ts）と TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 */

/**
 * チャットの答えに使うモデル（AI_MODELS から選ぶ）。
 * はじめは Claude Haiku 5.5 にしていた。ウェブ検索を足したあと、Haiku は検索の結果の文を
 * そのまま写したり、検索の前に英語で前置きを書いたりして、答えの形の指示を守りきれなかった
 * ため、Claude Sonnet 5.5 に替えた（2026-12-12 に運営者が決めた）。1回の費用の目安は、
 * 検索ありで $0.05〜0.07 ほど（Haiku の3〜4倍）。
 * 答え方を変えたら、AI の評価（`pnpm ai:eval --suite chat-answer`）で確かめる。
 */
export const CHAT_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/**
 * 1回の質問（chat_requests の1行）の結果。
 * - running: 答えを作っている（終わりを記録できなかったものも、これのまま残る）
 * - answered: 答えを最後まで返した
 * - truncated: 答えが長さの上限で切れた
 * - aborted: 読む人が止めた・ページを離れた（答えは届いたところまで残す）
 * - failed: LLM の呼び出しに失敗した（error_kind にエラーの種類。答えは届いたところまで）
 * - refused: 回数・費用の上限で断った（LLM は呼ばない。error_kind に上限の種類）。
 *   断った質問は、1日 CHAT_REFUSED_RECORD_DAILY_LIMIT 件まで残す（断った分で DB が
 *   増え続けないように）
 */
export const CHAT_REQUEST_OUTCOMES = [
  "running",
  "refused",
  "answered",
  "truncated",
  "aborted",
  "failed",
] as const;
export type ChatRequestOutcome = (typeof CHAT_REQUEST_OUTCOMES)[number];

/** 会話の1つの発言の、話し手。 */
export const CHAT_ROLES = ["user", "assistant"] as const;
export type ChatRole = (typeof CHAT_ROLES)[number];
