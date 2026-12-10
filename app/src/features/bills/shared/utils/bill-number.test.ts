import { describe, expect, it } from "vitest";
import {
  compareBillNumbers,
  createNumberCodec,
  formatBillNumber,
  parseBillNumber,
} from "./bill-number.ts";

describe("formatBillNumber", () => {
  it("区分ごとの頭の字を付ける", () => {
    expect(formatBillNumber({ series: "governor", number: 12 })).toBe("第12号");
    expect(formatBillNumber({ series: "report", number: 1 })).toBe("報第1号");
    expect(formatBillNumber({ series: "member", number: 3 })).toBe("議第3号");
    expect(formatBillNumber({ series: "committee", number: 1 })).toBe(
      "委第1号"
    );
  });
});

describe("parseBillNumber", () => {
  it("区分と連番に分ける", () => {
    expect(parseBillNumber("第35号")).toEqual({
      series: "governor",
      number: 35,
    });
    expect(parseBillNumber("報第8号")).toEqual({ series: "report", number: 8 });
    expect(parseBillNumber("議第5号")).toEqual({ series: "member", number: 5 });
    expect(parseBillNumber("委第2号")).toEqual({
      series: "committee",
      number: 2,
    });
  });

  it("全角の数字と、前後や間の空白を許す", () => {
    expect(parseBillNumber(" 第１２号 ")).toEqual({
      series: "governor",
      number: 12,
    });
    expect(parseBillNumber("議第　3　号")).toEqual({
      series: "member",
      number: 3,
    });
  });

  it("組み立てた番号を読み戻せる", () => {
    for (const item of [
      { series: "governor", number: 1 },
      { series: "report", number: 12 },
      { series: "member", number: 16 },
      { series: "committee", number: 3 },
    ] as const) {
      expect(parseBillNumber(formatBillNumber(item))).toEqual(item);
    }
  });

  it("このモデルにない区分（請願・陳情）や、番号でない文字列は null", () => {
    expect(parseBillNumber("請第1号")).toBeNull();
    expect(parseBillNumber("陳第1号")).toBeNull();
    expect(parseBillNumber("第0号")).toBeNull();
    expect(parseBillNumber("第号")).toBeNull();
    expect(parseBillNumber("第1回")).toBeNull();
    expect(parseBillNumber("")).toBeNull();
  });
});

describe("createNumberCodec", () => {
  it("区分を足せば、請願・陳情の番号も同じ形で扱える", () => {
    const codec = createNumberCodec({ petition: "請", statement: "陳" });

    expect(codec.format({ series: "petition", number: 4 })).toBe("請第4号");
    expect(codec.parse("陳第12号")).toEqual({
      series: "statement",
      number: 12,
    });
    expect(codec.parse("第1号")).toBeNull();
  });

  it("頭の字が重複していたら作らない", () => {
    expect(() => createNumberCodec({ a: "議", b: "議" })).toThrow();
  });
});

describe("compareBillNumbers", () => {
  it("知事提出 → 報告 → 議員提出 → 委員会提出、区分の中は連番の順に並べる", () => {
    const numbers = [
      "委第1号",
      "議第2号",
      "報第1号",
      "第10号",
      "議第1号",
      "第2号",
    ].map((text) => {
      const parsed = parseBillNumber(text);
      if (!parsed) throw new Error(text);
      return parsed;
    });

    expect(numbers.sort(compareBillNumbers).map(formatBillNumber)).toEqual([
      "第2号",
      "第10号",
      "報第1号",
      "議第1号",
      "議第2号",
      "委第1号",
    ]);
  });
});
