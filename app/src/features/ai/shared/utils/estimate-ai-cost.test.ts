import { describe, expect, it } from "vitest";
import { estimateAiCostMicroUsd, formatMicroUsd } from "./estimate-ai-cost.ts";

const NO_CACHE = {
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: null,
};

describe("estimateAiCostMicroUsd", () => {
  it("入力と出力の単価で数える", () => {
    // Sonnet 5.5: 入力 $2、出力 $10（100万トークンあたり）。
    expect(
      estimateAiCostMicroUsd("claude-sonnet-5-5", {
        inputTokens: 10_000,
        outputTokens: 5_000,
        ...NO_CACHE,
      })
    ).toBe(20_000 + 50_000);
  });

  it("キャッシュから読んだ分・書いた分は、それぞれの単価で数える", () => {
    expect(
      estimateAiCostMicroUsd("claude-sonnet-5-5", {
        inputTokens: 10_000,
        outputTokens: 0,
        cacheReadTokens: 4_000,
        cacheWriteTokens: 2_000,
        reasoningTokens: null,
      })
    ).toBe(4_000 * 2 + 4_000 * 0.1 + 2_000 * 2.5);
  });

  it("単価のないモデル・トークン数がないときは null", () => {
    expect(
      estimateAiCostMicroUsd("gpt-5.4", {
        inputTokens: 1,
        outputTokens: 1,
        ...NO_CACHE,
      })
    ).toBeNull();
    expect(
      estimateAiCostMicroUsd("claude-sonnet-5-5", {
        inputTokens: null,
        outputTokens: 1,
        ...NO_CACHE,
      })
    ).toBeNull();
  });
});

describe("formatMicroUsd", () => {
  it("ドルで出す", () => {
    expect(formatMicroUsd(70_000)).toBe("$0.0700");
    expect(formatMicroUsd(1_234_567)).toBe("$1.23");
    expect(formatMicroUsd(null)).toBe("不明");
  });
});
