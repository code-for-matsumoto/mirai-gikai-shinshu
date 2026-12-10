import { describe, expect, it } from "vitest";
import { formatCheckedAt } from "./format-checked-at.ts";

describe("formatCheckedAt", () => {
  it("UTC を日本時間に直して表示する", () => {
    expect(formatCheckedAt("2026-12-08T09:24:05Z")).toBe("2026年12月8日 18:24");
  });

  it("日付をまたぐ時刻は、日本時間の日付にする", () => {
    expect(formatCheckedAt("2026-12-31T15:00:00Z")).toBe("2027年1月1日 0:00");
  });

  it("分は2桁にそろえる", () => {
    expect(formatCheckedAt("2026-02-01T00:05:00Z")).toBe("2026年2月1日 9:05");
  });

  it("解釈できない文字列はそのまま返す", () => {
    expect(formatCheckedAt("not a date")).toBe("not a date");
  });
});
