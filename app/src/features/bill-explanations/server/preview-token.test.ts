import { describe, expect, it } from "vitest";
import { generatePreviewToken, isPreviewTokenShape } from "./preview-token.ts";

describe("generatePreviewToken", () => {
  it("URL に入れられる43文字で、毎回ちがう", () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => generatePreviewToken())
    );
    expect(tokens.size).toBe(100);
    for (const token of tokens) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(isPreviewTokenShape(token)).toBe(true);
    }
  });
});

describe("isPreviewTokenShape", () => {
  it("形の違うものを受け付けない", () => {
    expect(isPreviewTokenShape("")).toBe(false);
    expect(isPreviewTokenShape("a".repeat(42))).toBe(false);
    expect(isPreviewTokenShape(`${"a".repeat(42)}/`)).toBe(false);
  });
});
