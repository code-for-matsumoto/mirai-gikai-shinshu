import { describe, expect, it } from "vitest";
import {
  countSessionDays,
  sessionProgressPercent,
  formatMonthDayWithWeekday,
  formatSessionPeriod,
  weekdayOf,
} from "./session-period.ts";

describe("weekdayOf", () => {
  it("曜日を返す", () => {
    expect(weekdayOf("2026-11-26")).toBe("木");
    expect(weekdayOf("2026-12-11")).toBe("金");
    expect(weekdayOf("2026-10-14")).toBe("水");
  });

  it("日付として読めなければ null", () => {
    expect(weekdayOf("2026-02-30")).toBeNull();
  });
});

describe("formatMonthDayWithWeekday", () => {
  it("月・日・曜日にする", () => {
    expect(formatMonthDayWithWeekday("2026-12-04")).toBe("12月4日（金）");
  });
});

describe("countSessionDays", () => {
  it("両端を含めて数える（県議会の会期日程の日数と一致する）", () => {
    expect(countSessionDays("2026-11-26", "2026-12-11")).toBe(16);
    expect(countSessionDays("2026-09-24", "2026-10-14")).toBe(21);
    expect(countSessionDays("2026-06-18", "2026-07-03")).toBe(16);
    expect(countSessionDays("2026-05-01", "2026-05-01")).toBe(1);
  });
});

describe("formatSessionPeriod", () => {
  it("同じ年なら、閉会日の年を省く", () => {
    expect(
      formatSessionPeriod({ openedOn: "2026-11-26", closedOn: "2026-12-11" })
    ).toBe("令和8年11月26日〜12月11日（16日間）");
  });

  it("年をまたぐなら、閉会日にも年を書く", () => {
    expect(
      formatSessionPeriod({ openedOn: "2026-12-25", closedOn: "2027-01-05" })
    ).toBe("令和8年12月25日〜令和9年1月5日（12日間）");
  });

  it("閉会日が決まっていなければ「から」", () => {
    expect(
      formatSessionPeriod({ openedOn: "2027-02-15", closedOn: null })
    ).toBe("令和9年2月15日から");
  });

  it("開会日が決まっていなければ null", () => {
    expect(formatSessionPeriod({ openedOn: null, closedOn: null })).toBeNull();
  });
});

describe("sessionProgressPercent", () => {
  it("会期の何日目かを、会期の日数に対する百分率（整数）にする", () => {
    expect(sessionProgressPercent(1, 16)).toBe(6);
    expect(sessionProgressPercent(8, 16)).toBe(50);
    expect(sessionProgressPercent(16, 16)).toBe(100);
  });

  it("0 から 100 の間に収める", () => {
    expect(sessionProgressPercent(20, 16)).toBe(100);
    expect(sessionProgressPercent(-1, 16)).toBe(0);
  });

  it("会期の日数が 0 以下なら 0", () => {
    expect(sessionProgressPercent(3, 0)).toBe(0);
    expect(sessionProgressPercent(3, -2)).toBe(0);
  });
});
