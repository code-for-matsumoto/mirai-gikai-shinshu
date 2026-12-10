import { describe, expect, it } from "vitest";
import {
  describeBudgetAsOf,
  formatFiscalYear,
  parseFiscalYearSlug,
} from "./budget-labels.ts";

describe("formatFiscalYear", () => {
  it.each([
    [2019, "令和元年度"],
    [2020, "令和2年度"],
    [2026, "令和8年度"],
    [2027, "令和9年度"],
  ])("%d → %s", (fiscalYear, expected) => {
    expect(formatFiscalYear(fiscalYear)).toBe(expected);
  });

  it("令和より前は西暦のまま", () => {
    expect(formatFiscalYear(2018)).toBe("2018年度");
  });
});

describe("parseFiscalYearSlug", () => {
  it("4けたの年度を読む", () => {
    expect(parseFiscalYearSlug("2026")).toBe(2026);
  });

  it.each([
    "26",
    "02026",
    "2026a",
    "",
    "2018",
    "2101",
    "２０２６",
  ])("%s は読まない", (slug) => {
    expect(parseFiscalYearSlug(slug)).toBeNull();
  });
});

describe("describeBudgetAsOf", () => {
  it("案は、発表した日と、議決の前であることを書く", () => {
    expect(describeBudgetAsOf("proposed", "2026-02-05")).toBe(
      "令和8年2月5日に発表された当初予算案の数字です。県議会の議決の前の案で、審議で変わることがあります。"
    );
  });

  it("議決後は、議決した日を書く", () => {
    expect(describeBudgetAsOf("enacted", "2026-03-17")).toBe(
      "令和8年3月17日に県議会で議決された当初予算の数字です。"
    );
  });

  it("日付がなければ null", () => {
    expect(describeBudgetAsOf("proposed", null)).toBeNull();
  });
});
