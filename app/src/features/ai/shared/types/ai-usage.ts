/**
 * LLM の1回の呼び出しで使った量（トークン数）。プロバイダが返さなかったものは null。
 * 記録には、この数と、モデル・時間だけを残す（プロンプトと本文は残さない）。
 * - inputTokens: 入力の合計（キャッシュから読んだ分・書いた分を含む）
 * - outputTokens: 出力の合計（推論の分を含む）
 */
export type AiUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  reasoningTokens: number | null;
};
