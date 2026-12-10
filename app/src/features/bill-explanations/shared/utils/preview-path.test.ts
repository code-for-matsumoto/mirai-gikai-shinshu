import { describe, expect, it } from "vitest";
import { billPreviewPath, isPreviewPath } from "./preview-path.ts";

describe("isPreviewPath", () => {
  it("/preview の下だけを、プレビューのページとみなす", () => {
    expect(isPreviewPath("/preview/bills/abc")).toBe(true);
    expect(isPreviewPath("/preview")).toBe(true);
    expect(isPreviewPath("/previews")).toBe(false);
    expect(isPreviewPath("/sessions/2026-11-regular")).toBe(false);
  });
});

describe("billPreviewPath", () => {
  it("トークンからパスを作る", () => {
    expect(billPreviewPath("abc")).toBe("/preview/bills/abc");
  });
});
