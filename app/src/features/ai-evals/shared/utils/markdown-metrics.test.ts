import { describe, expect, it } from "vitest";
import {
  countBodyChars,
  countDisallowedMarkup,
  extractHeadings,
  measureSentenceLengths,
  splitSentences,
} from "./markdown-metrics.ts";

const BODY = `## 何が変わるか
手数料を**2,300円**にします。県の説明では、費用が上がりました！

- 対象は3つです
- 施行は令和9年4月1日です

| 項目 | 額 |
|---|---|
| 手数料 | 2,300円 |

### これから
県議会で審査します`;

describe("extractHeadings", () => {
  it("見出しの文字を順に返す", () => {
    expect(extractHeadings(BODY)).toEqual(["何が変わるか", "これから"]);
  });
});

describe("splitSentences", () => {
  it("見出しと表を除き、箇条書きの印と強調を外して、文に分ける", () => {
    expect(splitSentences(BODY)).toEqual([
      "手数料を2,300円にします",
      "県の説明では、費用が上がりました",
      "対象は3つです",
      "施行は令和9年4月1日です",
      "県議会で審査します",
    ]);
  });
});

describe("measureSentenceLengths", () => {
  it("目安を超えた文の数と、いちばん長い文の字数を返す", () => {
    expect(measureSentenceLengths(BODY, 13)).toEqual({
      sentences: 5,
      overLimit: 2,
      longest: 16,
    });
  });
});

describe("countBodyChars", () => {
  it("空白と Markdown の記号を除いて数える", () => {
    expect(countBodyChars("## 見出し\n- **強調**の文。\n| a |")).toBe(
      "見出し強調の文。a".length
    );
  });
});

describe("countDisallowedMarkup", () => {
  it("HTML・画像・リンク・URL を数える", () => {
    expect(countDisallowedMarkup(BODY)).toBe(0);
    expect(
      countDisallowedMarkup(
        "<b>太字</b> ![図](a.png) [県](https://example.com)"
      )
    ).toBe(5);
  });
});
