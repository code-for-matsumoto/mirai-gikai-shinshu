import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_INTRO_ANCHOR,
} from "../types/glossary.ts";
import {
  findGlossaryEntry,
  normalizeGlossaryWord,
} from "../utils/find-glossary-entry.ts";
import { GLOSSARY_ENTRIES } from "./glossary-entries.ts";

/** Issue #25 で、解説を必ず用意すると決めた語。 */
const REQUIRED_WORDS = [
  // 番号の区分
  "第1号",
  "報第1号",
  "議第1号",
  "委第1号",
  "請第1号",
  "陳第1号",
  // 議決の結果
  "可決",
  "原案可決",
  "修正可決",
  "否決",
  "同意",
  "承認",
  "認定",
  "継続審査",
  "採択",
  "不採択",
  "取下げ",
  // 議会のしくみ
  "定例会",
  "臨時会",
  "本会議",
  "委員会",
  "常任委員会",
  "特別委員会",
  "付託",
  "上程",
  "採決",
  "簡易採決",
  "記名投票",
  "専決処分",
  "意見書",
  "決議",
  "一般質問",
  "代表質問",
  "発言通告",
  "会派",
  "会議録",
  "当初予算",
  "補正予算",
  "条例",
  "事件議案",
  "人事案",
];

const slugs = GLOSSARY_ENTRIES.map((entry) => entry.slug);

describe("GLOSSARY_ENTRIES", () => {
  it("決めた語のすべてに解説がある", () => {
    const missing = REQUIRED_WORDS.filter((word) => !findGlossaryEntry(word));
    expect(missing).toEqual([]);
  });

  it("slug が重複しない", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("slug は URL のハッシュにそのまま使える形", () => {
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("slug が、ページの節のアンカーとぶつからない", () => {
    const sectionAnchors = [
      GLOSSARY_INTRO_ANCHOR,
      ...GLOSSARY_CATEGORIES.map(({ id }) => id),
    ];
    for (const anchor of sectionAnchors) {
      expect(slugs).not.toContain(anchor);
    }
  });

  it("見出しの語と別の言い方が、項目をまたいで重複しない", () => {
    const words = GLOSSARY_ENTRIES.flatMap((entry) =>
      [entry.term, ...(entry.aliases ?? [])].map(normalizeGlossaryWord)
    );
    const duplicated = words.filter(
      (word, index) => words.indexOf(word) !== index
    );
    expect(duplicated).toEqual([]);
  });

  it("どの語も、その語自身の項目を引ける", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      for (const word of [entry.term, ...(entry.aliases ?? [])]) {
        expect(findGlossaryEntry(word)?.slug).toBe(entry.slug);
      }
    }
  });

  it("関連する語は、すべて実在する別の項目を指す", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      const related = entry.related ?? [];
      expect(new Set(related).size).toBe(related.length);
      for (const slug of related) {
        expect(slug).not.toBe(entry.slug);
        expect(slugs).toContain(slug);
      }
    }
  });

  it("区分は決めたものだけを使い、どの区分にも項目がある", () => {
    const categoryIds: string[] = GLOSSARY_CATEGORIES.map(({ id }) => id);
    for (const entry of GLOSSARY_ENTRIES) {
      expect(categoryIds).toContain(entry.category);
    }
    for (const id of categoryIds) {
      expect(GLOSSARY_ENTRIES.some((entry) => entry.category === id)).toBe(
        true
      );
    }
  });

  it("番号の区分は、頭の字ごとに1つずつある", () => {
    const prefixes = GLOSSARY_ENTRIES.flatMap((entry) =>
      entry.numberPrefix === undefined ? [] : [entry.numberPrefix]
    );
    expect([...prefixes].sort()).toEqual(
      ["", "報", "議", "委", "請", "陳"].sort()
    );
  });

  it("解説は2〜4文で、句点で終わる", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      const sentences = entry.description.split("。").filter(Boolean);
      expect(entry.description.endsWith("。"), entry.term).toBe(true);
      expect(sentences.length, entry.term).toBeGreaterThanOrEqual(2);
      expect(sentences.length, entry.term).toBeLessThanOrEqual(4);
    }
  });

  it("読みがなはひらがなで書く", () => {
    for (const entry of GLOSSARY_ENTRIES) {
      expect(entry.reading, entry.term).toMatch(/^[ぁ-ゖー〇]+$/);
    }
  });
});

describe("入門の文章から張ったリンク", () => {
  it("<GlossaryTerm term> に渡した語が、すべて用語集にある", () => {
    const source = readFileSync(
      join(import.meta.dirname, "../../client/components/glossary-intro.tsx"),
      "utf-8"
    );
    const terms = [...source.matchAll(/<GlossaryTerm\s+term="([^"]+)"/g)].map(
      (match) => match[1] ?? ""
    );
    expect(terms.length).toBeGreaterThan(0);
    expect(terms.filter((term) => !findGlossaryEntry(term))).toEqual([]);
  });
});
