import { describe, expect, it } from "vitest";
import type { GlossaryEntry } from "../types/glossary.ts";
import {
  findGlossaryEntry,
  findGlossaryEntryBySlug,
  glossaryEntryHref,
  normalizeGlossaryWord,
} from "./find-glossary-entry.ts";

describe("normalizeGlossaryWord", () => {
  it("全角の数字を半角にし、空白を取り除く", () => {
    expect(normalizeGlossaryWord(" 委 第１２号　")).toBe("委第12号");
  });
});

describe("findGlossaryEntry", () => {
  it("見出しの語から引く", () => {
    expect(findGlossaryEntry("継続審査")?.slug).toBe("keizoku-shinsa");
  });

  it("別の言い方からも引く", () => {
    expect(findGlossaryEntry("簡易表決")?.slug).toBe("kani-saiketsu");
    expect(findGlossaryEntry("取り下げ")?.slug).toBe("torisage");
  });

  it("前後の空白は無視する", () => {
    expect(findGlossaryEntry(" 付託 ")?.slug).toBe("futaku");
  });

  it("番号から、その区分の項目を引く", () => {
    expect(findGlossaryEntry("第5号")?.slug).toBe("bango-dai");
    expect(findGlossaryEntry("報第12号")?.slug).toBe("bango-hodai");
    expect(findGlossaryEntry("議第1号")?.slug).toBe("bango-gidai");
    expect(findGlossaryEntry("委 第2号")?.slug).toBe("bango-idai");
    expect(findGlossaryEntry("請第11号")?.slug).toBe("bango-seidai");
    expect(findGlossaryEntry("陳第５２５号")?.slug).toBe("bango-chindai");
  });

  it("見出しの「第N号」の形でも引ける", () => {
    expect(findGlossaryEntry("報第N号")?.slug).toBe("bango-hodai");
    expect(findGlossaryEntry("第Ｎ号")?.slug).toBe("bango-dai");
  });

  it("知らない語や番号の形でないものは undefined", () => {
    expect(findGlossaryEntry("知らない語")).toBeUndefined();
    expect(findGlossaryEntry("")).toBeUndefined();
    expect(findGlossaryEntry("第号")).toBeUndefined();
    expect(findGlossaryEntry("案第1号")).toBeUndefined();
    expect(findGlossaryEntry("第1号議案の件")).toBeUndefined();
  });

  it("渡した項目の中から引く", () => {
    const entries: GlossaryEntry[] = [
      {
        slug: "sample",
        term: "見本",
        reading: "みほん",
        category: "system",
        description: "見本です。テスト用です。",
      },
    ];
    expect(findGlossaryEntry("見本", entries)?.slug).toBe("sample");
    expect(findGlossaryEntry("可決", entries)).toBeUndefined();
    expect(findGlossaryEntry("第1号", entries)).toBeUndefined();
  });
});

describe("findGlossaryEntryBySlug", () => {
  it("slug から項目を引き、ない slug は undefined", () => {
    expect(findGlossaryEntryBySlug("futaku")?.term).toBe("付託");
    expect(findGlossaryEntryBySlug("nai")).toBeUndefined();
  });
});

describe("glossaryEntryHref", () => {
  it("用語集のページの、その項目のアンカーを指す", () => {
    const entry = findGlossaryEntry("継続審査");
    expect(entry && glossaryEntryHref(entry)).toBe("/glossary#keizoku-shinsa");
  });
});
