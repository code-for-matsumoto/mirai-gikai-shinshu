import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatTokenCount,
  startOfJapanMonthUtc,
  toAiDraftRunView,
} from "./ai-draft-views.ts";

const baseRun = {
  id: 1,
  status: "succeeded" as const,
  startedAt: "2026-12-11T01:00:00Z",
  actorName: "管理者",
  modelId: "claude-sonnet-5-5",
  sources: [{}, {}],
  sourceTextLength: 1200,
  inputTokens: 12_345,
  outputTokens: 4_000,
  cacheReadTokens: 0,
  reasoningTokens: 800,
  estimatedCostMicroUsd: 64_690,
  durationMs: 83_400,
  errorMessage: null,
};

describe("formatDuration", () => {
  it("秒と分にする", () => {
    expect(formatDuration(45_200)).toBe("45秒");
    expect(formatDuration(83_400)).toBe("1分23秒");
    expect(formatDuration(120_000)).toBe("2分");
  });

  it("記録がなければ「—」", () => {
    expect(formatDuration(null)).toBe("—");
  });
});

describe("formatTokenCount", () => {
  it("桁を区切る。記録がなければ「—」", () => {
    expect(formatTokenCount(12_345)).toBe("12,345");
    expect(formatTokenCount(null)).toBe("—");
  });
});

describe("toAiDraftRunView", () => {
  it("終わった実行は、使った量と費用を出す", () => {
    const view = toAiDraftRunView(baseRun);
    expect(view).toMatchObject({
      statusLabel: "完了",
      sourceCount: 2,
      inputTokens: "12,345",
      outputTokens: "4,000",
      reasoningTokens: "800",
      cost: "$0.0647",
      duration: "1分23秒",
    });
  });

  it("実行中は、費用を「—」にする", () => {
    const view = toAiDraftRunView({
      ...baseRun,
      status: "running",
      inputTokens: null,
      outputTokens: null,
      estimatedCostMicroUsd: null,
      durationMs: null,
    });
    expect(view.statusLabel).toBe("作成中");
    expect(view.cost).toBe("—");
    expect(view.duration).toBe("—");
  });

  it("呼ぶ前に失敗した実行は、費用を「—」、単価のないモデルは「不明」にする", () => {
    expect(
      toAiDraftRunView({
        ...baseRun,
        status: "failed",
        inputTokens: null,
        outputTokens: null,
        estimatedCostMicroUsd: null,
        errorMessage: "LLM の設定がない（ANTHROPIC_API_KEY）",
      }).cost
    ).toBe("—");
    expect(
      toAiDraftRunView({
        ...baseRun,
        modelId: "gpt-5.4",
        estimatedCostMicroUsd: null,
      }).cost
    ).toBe("不明");
  });
});

describe("startOfJapanMonthUtc", () => {
  it("日本時間の月の初めを、UTC の時刻で返す", () => {
    expect(startOfJapanMonthUtc(new Date("2026-12-11T03:00:00Z"))).toEqual({
      startedFrom: "2026-11-30T15:00:00Z",
      label: "2026年12月",
    });
  });

  it("UTC ではまだ前の月でも、日本時間で次の月なら次の月にする", () => {
    expect(startOfJapanMonthUtc(new Date("2026-12-31T16:00:00Z"))).toEqual({
      startedFrom: "2026-12-31T15:00:00Z",
      label: "2027年1月",
    });
  });
});
