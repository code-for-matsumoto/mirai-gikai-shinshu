import { describe, expect, it } from "vitest";
import {
  collectSourceNumbers,
  countChars,
  countUnsupportedNumbers,
  createCopyingMeter,
  extractNumberMentions,
  findTerms,
  matchesSourceNumber,
  measureCopying,
  mentionsAmount,
  normalizeForMatch,
} from "./eval-text.ts";

describe("normalizeForMatch", () => {
  it("全角・半角、空白、強調の印、数字のカンマの違いをなくす", () => {
    expect(normalizeForMatch("**３８億４，５００万円** を\n計上")).toBe(
      "38億4500万円を計上"
    );
  });

  it("和暦のあとのかっこ書きの西暦を外す", () => {
    expect(
      normalizeForMatch("令和9年（2027年）4月1日、令和8年度(2026年度)")
    ).toBe("令和9年4月1日、令和8年度");
  });
});

describe("findTerms", () => {
  it("文の中にある語だけを、重ねずに返す", () => {
    expect(
      findTerms("令和９年４月１日から施行します。", [
        "令和9年4月1日",
        "2027年4月1日",
        "令和9年4月1日",
      ])
    ).toEqual(["令和9年4月1日"]);
    expect(
      findTerms("令和9年（2027年）4月1日から施行します。", ["令和9年4月1日"])
    ).toEqual(["令和9年4月1日"]);
  });

  it("空の語は見つからないことにする", () => {
    expect(findTerms("本文", ["", " "])).toEqual([]);
  });
});

describe("extractNumberMentions", () => {
  it("兆・億・万でつないだ金額を、1つの値にする", () => {
    expect(
      extractNumberMentions("総額は1兆418億7,600万円、補正は38億4,500万円です")
    ).toEqual([
      { value: 1_041_876_000_000, approximate: false },
      { value: 3_845_000_000, approximate: false },
    ]);
  });

  it("「千円」は1,000倍にし、「約」の付いた数に印を付ける", () => {
    expect(extractNumberMentions("4,862,000千円（約49億円）")).toEqual([
      { value: 4_862_000_000, approximate: false },
      { value: 4_900_000_000, approximate: true },
    ]);
  });

  it("全角の数字と、小数を読む", () => {
    expect(extractNumberMentions("１，２００円と0.4%")).toEqual([
      { value: 1_200, approximate: false },
      { value: 0.4, approximate: false },
    ]);
  });

  it("番号つきの箇条書き・見出しの番号は数えない", () => {
    expect(
      extractNumberMentions("## 1. 背景\n2. 手数料は450円\n3) 次へ")
    ).toEqual([{ value: 450, approximate: false }]);
  });
});

describe("collectSourceNumbers", () => {
  it("和暦の年には西暦の年を、西暦の年には和暦の年を足す", () => {
    const values = collectSourceNumbers([
      "令和9年4月1日から",
      "上程された日: 令和8年11月26日（2026-11-26）",
    ]);
    expect(values).toEqual(
      expect.arrayContaining([9, 2027, 8, 2026, 11, 26, 1, 4])
    );
  });

  it("平成の年も西暦にする", () => {
    expect(collectSourceNumbers(["平成30年度"])).toContain(2018);
  });
});

describe("matchesSourceNumber", () => {
  it("「約」のない数は、値が同じときだけ合う", () => {
    expect(
      matchesSourceNumber({ value: 3_845, approximate: false }, [3_845], 0.1)
    ).toBe(true);
    expect(
      matchesSourceNumber({ value: 3_800, approximate: false }, [3_845], 0.1)
    ).toBe(false);
  });

  it("「約」の付いた数は、まるめの幅の中なら合う", () => {
    expect(
      matchesSourceNumber({ value: 3_800, approximate: true }, [3_845], 0.1)
    ).toBe(true);
    expect(
      matchesSourceNumber({ value: 3_000, approximate: true }, [3_845], 0.1)
    ).toBe(false);
  });
});

describe("countUnsupportedNumbers", () => {
  const sources = ["補正の額は38億4,500万円です。施行は令和9年4月1日です。"];
  const options = { smallNumberMax: 10, tolerance: 0.1 };

  it("出典にある数・書き換えた年・まるめた数・小さな数は数えない", () => {
    expect(
      countUnsupportedNumbers(
        "補正の額は約38億円です。2027年4月1日から。3つの事業。",
        sources,
        options
      )
    ).toEqual({ checked: 2, unsupported: 0 });
  });

  it("出典にない数を数える（足し算で作った数も）", () => {
    expect(
      countUnsupportedNumbers(
        "補正の額は38億4,500万円で、内訳の合計は34億1,500万円です。",
        sources,
        options
      )
    ).toEqual({ checked: 2, unsupported: 1 });
  });
});

describe("mentionsAmount", () => {
  it("書き方が違っても、値が同じなら書かれているとする", () => {
    expect(mentionsAmount("3,845,000千円", 3_845_000_000, 0.1)).toBe(true);
    expect(mentionsAmount("約38億円", 3_845_000_000, 0.1)).toBe(true);
    expect(mentionsAmount("38億円", 3_845_000_000, 0.1)).toBe(false);
  });
});

describe("countChars", () => {
  it("空白を除いた字数を数える", () => {
    expect(countChars("県議会 で\n可決")).toBe(6);
  });
});

describe("measureCopying", () => {
  const source =
    "県は、この事故のあと、管内の県道の見回りの回数を、月に1回から月に2回に増やしました。";

  it("出典と同じ文字が続く長さと、その割合を数える", () => {
    const copied = measureCopying(source, [source], 15);
    expect(copied.longestRun).toBe(normalizeForMatch(source).length);
    expect(copied.copiedRatio).toBe(1);
  });

  it("書き直した文は、同じ並びが短い", () => {
    const rewritten = measureCopying(
      "事故のあと、県は県道を見回る回数を月2回に増やしています。",
      [source],
      15
    );
    expect(rewritten.longestRun).toBeLessThan(15);
    expect(rewritten.copiedRatio).toBe(0);
  });

  it("ngram より短い文は数えない", () => {
    expect(measureCopying("短い", [source], 15)).toEqual({
      longestRun: 0,
      copiedRatio: 0,
    });
  });

  it("createCopyingMeter は、出典を1度だけ読んで、いくつもの文に同じ結果を返す", () => {
    const meter = createCopyingMeter([source], 15);
    const texts = [
      source,
      "事故のあと、県は県道を見回る回数を月2回に増やしています。",
    ];
    for (const text of texts) {
      expect(meter(text)).toEqual(measureCopying(text, [source], 15));
    }
  });
});
