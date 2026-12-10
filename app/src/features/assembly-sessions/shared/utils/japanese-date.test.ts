import { describe, expect, it } from "vitest";
import {
  formatJapaneseDate,
  formatJapaneseEraYear,
  isIsoDate,
  parseJapaneseDate,
  toJapaneseEraYear,
} from "./japanese-date.ts";

describe("isIsoDate", () => {
  it("YYYY-MM-DD の実在する日付を受け付ける", () => {
    expect(isIsoDate("2026-11-26")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("暦にない日付を弾く", () => {
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-04-31")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-00-10")).toBe(false);
    expect(isIsoDate("2100-02-29")).toBe(false);
  });

  it("形が違う文字列を弾く", () => {
    expect(isIsoDate("2026-1-5")).toBe(false);
    expect(isIsoDate("2026/11/26")).toBe(false);
    expect(isIsoDate("2026-11-26T00:00:00Z")).toBe(false);
    expect(isIsoDate("")).toBe(false);
  });
});

describe("toJapaneseEraYear", () => {
  it("令和の年に直す", () => {
    expect(toJapaneseEraYear("2026-11-26")).toEqual({ era: "令和", year: 8 });
  });

  it("元号が変わる日を境に分ける", () => {
    expect(toJapaneseEraYear("2019-04-30")).toEqual({ era: "平成", year: 31 });
    expect(toJapaneseEraYear("2019-05-01")).toEqual({ era: "令和", year: 1 });
    expect(toJapaneseEraYear("1989-01-07")).toEqual({ era: "昭和", year: 64 });
    expect(toJapaneseEraYear("1989-01-08")).toEqual({ era: "平成", year: 1 });
  });

  it("昭和より前と、読めない日付は null", () => {
    expect(toJapaneseEraYear("1926-12-24")).toBeNull();
    expect(toJapaneseEraYear("2026-02-30")).toBeNull();
  });
});

describe("formatJapaneseEraYear", () => {
  it("1年は「元年」にする", () => {
    expect(formatJapaneseEraYear({ era: "令和", year: 1 })).toBe("令和元年");
    expect(formatJapaneseEraYear({ era: "令和", year: 8 })).toBe("令和8年");
  });
});

describe("formatJapaneseDate", () => {
  it("「令和8年11月26日」の形にする", () => {
    expect(formatJapaneseDate("2026-11-26")).toBe("令和8年11月26日");
    expect(formatJapaneseDate("2026-01-05")).toBe("令和8年1月5日");
    expect(formatJapaneseDate("2019-05-01")).toBe("令和元年5月1日");
  });

  it("読めない日付はそのまま返す", () => {
    expect(formatJapaneseDate("未定")).toBe("未定");
  });
});

describe("parseJapaneseDate", () => {
  it("和暦の日付を YYYY-MM-DD にする", () => {
    expect(parseJapaneseDate("令和8年12月4日")).toBe("2026-12-04");
    expect(parseJapaneseDate("平成31年4月30日")).toBe("2019-04-30");
  });

  it("元年・全角の数字・空白を読む", () => {
    expect(parseJapaneseDate("令和元年５月１日")).toBe("2019-05-01");
    expect(parseJapaneseDate(" 令和8年 10月6日 ")).toBe("2026-10-06");
  });

  it("読めないものと暦にない日付は null", () => {
    expect(parseJapaneseDate("12月4日")).toBeNull();
    expect(parseJapaneseDate("令和8年2月30日")).toBeNull();
    expect(parseJapaneseDate("大正8年1月1日")).toBeNull();
    expect(parseJapaneseDate("")).toBeNull();
  });
});
