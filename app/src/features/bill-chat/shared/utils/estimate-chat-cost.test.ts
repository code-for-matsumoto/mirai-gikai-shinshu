import { describe, expect, it } from "vitest";
import { estimateAiCostMicroUsd } from "#src/features/ai/shared/utils/estimate-ai-cost.ts";
import { CHAT_WEB_SEARCH_COST_MICRO_USD } from "./chat-settings.ts";
import { estimateChatCostMicroUsd } from "./estimate-chat-cost.ts";

const USAGE = {
  inputTokens: 12_000,
  outputTokens: 400,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: null,
};

describe("estimateChatCostMicroUsd", () => {
  it("トークンの分に、ウェブ検索の回数の分を足す", () => {
    const tokens = estimateAiCostMicroUsd("claude-haiku-5-5", USAGE) ?? 0;
    expect(estimateChatCostMicroUsd("claude-haiku-5-5", USAGE, 0)).toBe(
      tokens
    );
    expect(estimateChatCostMicroUsd("claude-haiku-5-5", USAGE, 2)).toBe(
      tokens + 2 * CHAT_WEB_SEARCH_COST_MICRO_USD
    );
  });

  it("トークン数が分からなければ null", () => {
    expect(
      estimateChatCostMicroUsd(
        "claude-haiku-5-5",
        { ...USAGE, inputTokens: null },
        1
      )
    ).toBeNull();
  });
});
