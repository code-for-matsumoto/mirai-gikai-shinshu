import type { LanguageModelUsage } from "ai";
import type { AiUsage } from "../shared/types/ai-usage.ts";

/** Vercel AI SDK の使用量を、記録に残す形にする（数だけ）。 */
export function toAiUsage(usage: LanguageModelUsage): AiUsage {
  return {
    inputTokens: usage.inputTokens ?? null,
    outputTokens: usage.outputTokens ?? null,
    cacheReadTokens: usage.inputTokenDetails?.cacheReadTokens ?? null,
    cacheWriteTokens: usage.inputTokenDetails?.cacheWriteTokens ?? null,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens ?? null,
  };
}
