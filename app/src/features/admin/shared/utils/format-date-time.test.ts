import { describe, expect, it } from "vitest";
import { formatJapanDateTime } from "./format-date-time.ts";

const NOW = new Date("2026-12-10T05:00:00Z");

describe("formatJapanDateTime", () => {
  it("日本時間の月日と時刻にする", () => {
    expect(formatJapanDateTime("2026-12-10T05:03:00Z", NOW)).toBe(
      "12月10日 14:03"
    );
  });

  it("日本時間で日付が変わるところを正しく扱う", () => {
    expect(formatJapanDateTime("2026-12-09T15:00:00Z", NOW)).toBe(
      "12月10日 0:00"
    );
  });

  it("今年でなければ年を付ける。読めない値はそのまま", () => {
    expect(formatJapanDateTime("2025-12-31T14:59:00Z", NOW)).toBe(
      "2025年12月31日 23:59"
    );
    expect(formatJapanDateTime("不明", NOW)).toBe("不明");
  });
});
