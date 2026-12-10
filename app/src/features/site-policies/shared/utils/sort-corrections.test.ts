import { describe, expect, it } from "vitest";
import type { Correction } from "../types/policy-document.ts";
import { sortCorrectionsNewestFirst } from "./sort-corrections.ts";

function correction(date: string, summary: string): Correction {
  return {
    date,
    pagePath: "/glossary",
    pageTitle: "議会の用語集",
    summary,
    reason: "テスト用の理由",
  };
}

describe("sortCorrectionsNewestFirst", () => {
  it("新しい日付の順に並べ、同じ日のものは渡した順のまま", () => {
    const sorted = sortCorrectionsNewestFirst([
      correction("2026-12-01", "a"),
      correction("2027-01-15", "b"),
      correction("2026-12-01", "c"),
      correction("2027-02-01", "d"),
    ]);
    expect(sorted.map(({ summary }) => summary)).toEqual(["d", "b", "a", "c"]);
  });

  it("渡した配列を変えない", () => {
    const original = [
      correction("2026-12-01", "a"),
      correction("2027-01-15", "b"),
    ];
    sortCorrectionsNewestFirst(original);
    expect(original.map(({ summary }) => summary)).toEqual(["a", "b"]);
  });

  it("空の配列には空の配列を返す", () => {
    expect(sortCorrectionsNewestFirst([])).toEqual([]);
  });
});
