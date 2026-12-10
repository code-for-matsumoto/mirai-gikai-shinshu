import { describe, expect, it } from "vitest";
import type { GlossaryEntry } from "../types/glossary.ts";
import { groupGlossaryEntries } from "./group-glossary-entries.ts";

function entry(
  slug: string,
  category: GlossaryEntry["category"]
): GlossaryEntry {
  return {
    slug,
    term: slug,
    reading: "てすと",
    category,
    description: "テストです。テスト用です。",
  };
}

describe("groupGlossaryEntries", () => {
  it("区分の決まった順にまとめ、区分の中は渡した順のまま", () => {
    const groups = groupGlossaryEntries([
      entry("b", "system"),
      entry("a", "results"),
      entry("c", "system"),
      entry("d", "numbers"),
    ]);
    expect(
      groups.map((group) => [
        group.category.id,
        group.entries.map(({ slug }) => slug),
      ])
    ).toEqual([
      ["numbers", ["d"]],
      ["results", ["a"]],
      ["system", ["b", "c"]],
    ]);
  });

  it("項目のない区分は返さない", () => {
    const groups = groupGlossaryEntries([entry("a", "results")]);
    expect(groups.map((group) => group.category.id)).toEqual(["results"]);
  });
});
