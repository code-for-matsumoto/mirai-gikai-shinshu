import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { CHAT_WEB_SEARCH_COST_MICRO_USD } from "./chat-settings.ts";

/**
 * AI チャットの1回の答えの費用の目安（100万分の1ドル）。トークンの分に、ウェブ検索の
 * 回数の分を足す（検索の料金は、トークン数には入らないため）。トークンの分が分からなければ
 * null（1日の上限では、費用の分からない質問として数える）。
 */
export function estimateChatCostMicroUsd(
  modelId: AiModelId,
  usage: AiUsage,
  webSearches: number
): number | null {
  const tokenCost = estimateAiCostMicroUsd(modelId, usage);
  if (tokenCost === null) {
    return null;
  }
  return tokenCost + Math.max(0, webSearches) * CHAT_WEB_SEARCH_COST_MICRO_USD;
}
