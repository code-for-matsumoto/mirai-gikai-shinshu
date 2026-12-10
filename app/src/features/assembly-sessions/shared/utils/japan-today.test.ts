import { describe, expect, it } from "vitest";
import { isoTimestampToJapanDate, toJapanDate } from "./japan-today.ts";

describe("toJapanDate", () => {
  it("UTC の15時より前は、日本時間でも同じ日", () => {
    expect(toJapanDate(new Date("2026-12-10T14:59:59Z"))).toBe("2026-12-10");
  });

  it("UTC の15時からは、日本時間では次の日", () => {
    expect(toJapanDate(new Date("2026-12-10T15:00:00Z"))).toBe("2026-12-11");
    expect(toJapanDate(new Date("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
  });
});

describe("isoTimestampToJapanDate", () => {
  it("DB の UTC の時刻を、日本時間の日付にする", () => {
    expect(isoTimestampToJapanDate("2026-12-04T16:30:00Z")).toBe("2026-12-05");
    expect(isoTimestampToJapanDate("2026-12-04T01:00:00Z")).toBe("2026-12-04");
  });

  it("読めなければ null", () => {
    expect(isoTimestampToJapanDate("not a date")).toBeNull();
  });
});
