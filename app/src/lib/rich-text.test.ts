import { describe, expect, it } from "vitest";
import {
  isExternalHref,
  type RichText,
  richTextLinks,
  richTextToPlain,
} from "./rich-text.ts";

const withLink: RichText = [
  "詳しくは",
  { text: "編集方針", href: "/editorial-policy" },
  "を見てください。",
];

describe("isExternalHref", () => {
  it("http・https・mailto・tel を外部とみなす", () => {
    expect(isExternalHref("https://example.com/")).toBe(true);
    expect(isExternalHref("http://example.com/")).toBe(true);
    expect(isExternalHref("mailto:info@example.com")).toBe(true);
    expect(isExternalHref("tel:0000000000")).toBe(true);
  });

  it("サイト内のパスとページ内のアンカーは外部としない", () => {
    expect(isExternalHref("/about")).toBe(false);
    expect(isExternalHref("#contact")).toBe(false);
  });
});

describe("richTextToPlain", () => {
  it("文字列はそのまま返す", () => {
    expect(richTextToPlain("そのままの文")).toBe("そのままの文");
  });

  it("リンクの文字を含めてつなぐ", () => {
    expect(richTextToPlain(withLink)).toBe("詳しくは編集方針を見てください。");
  });
});

describe("richTextLinks", () => {
  it("リンクだけを順に返す", () => {
    expect(richTextLinks(withLink)).toEqual([
      { text: "編集方針", href: "/editorial-policy" },
    ]);
    expect(richTextLinks("リンクのない文")).toEqual([]);
  });
});
