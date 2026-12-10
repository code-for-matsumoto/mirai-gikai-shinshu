import { describe, expect, it } from "vitest";
import { AI_MODELS, AI_PROVIDERS } from "../types/ai-model-values.ts";
import { getAiModelProvider, isAiModelId } from "./ai-model.ts";

describe("isAiModelId", () => {
  it("一覧にあるモデルの ID なら true", () => {
    expect(isAiModelId("gpt-5.4-mini")).toBe(true);
    expect(isAiModelId("claude-haiku-5-5")).toBe(true);
  });

  it("一覧にない ID なら false", () => {
    expect(isAiModelId("gpt-4o")).toBe(false);
    expect(isAiModelId("")).toBe(false);
  });
});

describe("getAiModelProvider", () => {
  it("モデルを提供するプロバイダを返す", () => {
    expect(getAiModelProvider("gpt-5.4-mini")).toBe("openai");
    expect(getAiModelProvider("gpt-5.4")).toBe("openai");
    expect(getAiModelProvider("claude-haiku-5-5")).toBe("anthropic");
    expect(getAiModelProvider("claude-opus-5-5")).toBe("anthropic");
  });
});

describe("AI_MODELS", () => {
  it("ID が重ならない", () => {
    const ids = AI_MODELS.map((model) => model.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("どのプロバイダにも1つ以上のモデルがある", () => {
    for (const provider of AI_PROVIDERS) {
      expect(AI_MODELS.some((model) => model.provider === provider)).toBe(true);
    }
  });
});
