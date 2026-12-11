import { describe, expect, it } from "vitest";
import {
  aiDraftBatchSessionQuerySchema,
  aiDraftBatchStartFormSchema,
} from "./ai-draft-batch-form.ts";

const ROW = {
  title: "架空の提出予定条例案の概要",
  publisher: "長野県",
  url: "https://example.com/gaiyo.pdf",
  pageUrl: "https://example.com/bukaigi.html",
  checkedOn: "2026-11-20",
  text: "架空の概要。",
};

function issuePaths(result: { success: boolean; error?: unknown }) {
  const error = result.error as { issues: { path: PropertyKey[] }[] };
  return error.issues.map((issue) => issue.path.join("."));
}

describe("aiDraftBatchStartFormSchema", () => {
  it("会期・議案（重なりを除く）・資料を読む", () => {
    const result = aiDraftBatchStartFormSchema.parse({
      sessionId: "3",
      billIds: ["5", "4", "5"],
      sources: [ROW],
    });
    expect(result.sessionId).toBe(3);
    expect(result.billIds).toEqual([5, 4]);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].source.pageUrl).toBe(
      "https://example.com/bukaigi.html"
    );
  });

  it("議案を選んでいなければ誤りにする", () => {
    const result = aiDraftBatchStartFormSchema.safeParse({
      sessionId: "3",
      sources: [ROW],
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual(["billIds"]);
  });

  it("議案は40件まで", () => {
    const result = aiDraftBatchStartFormSchema.safeParse({
      sessionId: "3",
      billIds: Array.from({ length: 41 }, (_, index) => String(index + 1)),
      sources: [ROW],
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual(["billIds"]);
  });

  it("資料は1件30,000字まで、合わせて60,000字まで", () => {
    const tooLong = aiDraftBatchStartFormSchema.safeParse({
      sessionId: "3",
      billIds: ["1"],
      sources: [{ ...ROW, text: "あ".repeat(30_001) }],
    });
    expect(issuePaths(tooLong)).toEqual(["sources.0.text"]);
    const long = { ...ROW, text: "あ".repeat(25_000) };
    const tooMuch = aiDraftBatchStartFormSchema.safeParse({
      sessionId: "3",
      billIds: ["1"],
      sources: [long, long, long],
    });
    expect(issuePaths(tooMuch)).toEqual(["sources"]);
    expect(
      aiDraftBatchStartFormSchema.safeParse({
        sessionId: "3",
        billIds: ["1"],
        sources: [long, long],
      }).success
    ).toBe(true);
  });

  it("資料が1件もなければ誤りにする", () => {
    const result = aiDraftBatchStartFormSchema.safeParse({
      sessionId: "3",
      billIds: ["1"],
      sources: [],
    });
    expect(issuePaths(result)).toEqual(["sources"]);
  });
});

describe("aiDraftBatchSessionQuerySchema", () => {
  it("読めない会期は、選んでいないことにする", () => {
    expect(aiDraftBatchSessionQuerySchema.parse({ session: "2" })).toEqual({
      session: 2,
    });
    expect(aiDraftBatchSessionQuerySchema.parse({ session: "x" })).toEqual({
      session: undefined,
    });
    expect(aiDraftBatchSessionQuerySchema.parse({})).toEqual({
      session: undefined,
    });
  });
});
