import { describe, expect, it } from "vitest";
import {
  aiDraftImportFormSchema,
  aiDraftStartFormSchema,
} from "./ai-draft-form.ts";

const ROW = {
  title: "架空の議案説明要旨",
  publisher: "長野県",
  url: "https://example.com/youshi.pdf",
  pageUrl: "",
  checkedOn: "2026-12-01",
  text: "架空の本文。\r\n二行目。",
};

const BLANK = {
  title: "",
  publisher: "",
  url: "",
  pageUrl: "",
  checkedOn: "",
  text: "",
};

function issuePaths(result: { success: boolean; error?: unknown }) {
  const error = result.error as { issues: { path: PropertyKey[] }[] };
  return error.issues.map((issue) => issue.path.join("."));
}

describe("aiDraftStartFormSchema", () => {
  it("空の行を除き、出典と本文に分ける", () => {
    const result = aiDraftStartFormSchema.safeParse({
      sources: [ROW, BLANK],
    });
    expect(result.success).toBe(true);
    expect(result.data?.sources).toEqual([
      {
        source: {
          title: "架空の議案説明要旨",
          publisher: "長野県",
          url: "https://example.com/youshi.pdf",
          pageUrl: null,
          checkedOn: "2026-12-01",
        },
        text: "架空の本文。\n二行目。",
      },
    ]);
  });

  it("出典が1件もなければ誤りにする", () => {
    const result = aiDraftStartFormSchema.safeParse({ sources: [BLANK] });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual(["sources"]);
  });

  it("書きかけの行は、足りない欄ごとに誤りにする", () => {
    const result = aiDraftStartFormSchema.safeParse({
      sources: [{ ...ROW, text: " ", url: "http://example.com" }],
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result).sort()).toEqual([
      "sources.0.text",
      "sources.0.url",
    ]);
  });

  it("本文の合計が長すぎれば誤りにする", () => {
    const long = { ...ROW, text: "あ".repeat(20_000) };
    const result = aiDraftStartFormSchema.safeParse({
      sources: [long, long, long],
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual(["sources"]);
  });
});

describe("aiDraftImportFormSchema", () => {
  it("下書きの ID と、見ていた版数を読む（まだ解説がなければ 0）", () => {
    expect(
      aiDraftImportFormSchema.parse({ draftId: "3", checkedRevision: "0" })
    ).toEqual({ draftId: 3, checkedRevision: 0 });
    expect(
      aiDraftImportFormSchema.safeParse({ draftId: "x", checkedRevision: "1" })
        .success
    ).toBe(false);
  });
});
