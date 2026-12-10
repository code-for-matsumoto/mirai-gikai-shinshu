import { describe, expect, it } from "vitest";
import { formatBillSlug, parseBillSlug } from "./bill-slug.ts";

describe("formatBillSlug", () => {
  it("区分と連番をつなぐ", () => {
    expect(formatBillSlug({ series: "governor", number: 1 })).toBe(
      "governor-1"
    );
    expect(formatBillSlug({ series: "report", number: 12 })).toBe("report-12");
  });
});

describe("parseBillSlug", () => {
  it.each([
    ["governor-1", { series: "governor", number: 1 }],
    ["report-12", { series: "report", number: 12 }],
    ["member-3", { series: "member", number: 3 }],
    ["committee-2", { series: "committee", number: 2 }],
  ] as const)("%s を読む", (slug, expected) => {
    expect(parseBillSlug(slug)).toEqual(expected);
  });

  it.each([
    "governor-0",
    "governor-01",
    "governor-",
    "governor",
    "petition-1",
    "1",
    "governor-1.5",
    "Governor-1",
    "governor-99999999999999999999",
  ])("読めない識別子 %s は null", (slug) => {
    expect(parseBillSlug(slug)).toBeNull();
  });
});
