import { AI_MODEL_PRICES } from "../data/ai-model-prices.ts";
import type { AiModelId } from "../types/ai-model-values.ts";
import type { AiUsage } from "../types/ai-usage.ts";

const TOKENS_PER_PRICE_UNIT = 1_000_000;
/** 1ドルを、記録に使う単位（100万分の1ドル）にする。 */
export const MICRO_USD_PER_USD = 1_000_000;

/**
 * 使った量から、おおよその費用を、100万分の1ドルの整数で返す（DB に整数で残すため）。
 * 単価のないモデル、入力と出力のトークン数がないときは null。
 * キャッシュから読んだ分・書いた分は、それぞれの単価で数え、残りを入力の単価で数える。
 * 推論の分は出力に含まれている（AI SDK の outputTokens）。
 */
export function estimateAiCostMicroUsd(
  modelId: AiModelId,
  usage: AiUsage
): number | null {
  const price = AI_MODEL_PRICES[modelId];
  if (
    price === undefined ||
    usage.inputTokens === null ||
    usage.outputTokens === null
  ) {
    return null;
  }
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  const uncached = Math.max(0, usage.inputTokens - cacheRead - cacheWrite);
  // 単価は「100万トークンあたりのドル」なので、トークン数×単価が、そのまま
  // 100万分の1ドルの数になる。
  const microUsd =
    (uncached * price.input +
      cacheRead * price.cacheRead +
      cacheWrite * price.cacheWrite +
      usage.outputTokens * price.output) *
    (MICRO_USD_PER_USD / TOKENS_PER_PRICE_UNIT);
  return Math.round(microUsd);
}

/** 100万分の1ドルの整数を、「$0.0123」の形にする。null は「不明」。 */
export function formatMicroUsd(microUsd: number | null): string {
  if (microUsd === null) {
    return "不明";
  }
  const usd = microUsd / MICRO_USD_PER_USD;
  return `$${usd.toFixed(usd >= 1 ? 2 : 4)}`;
}
