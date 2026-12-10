import { describe, expect, it } from "vitest";
import { decideReportIntake, intakeWindows } from "./decide-report-intake.ts";
import {
  REPORT_BURST_LIMIT,
  REPORT_DAILY_LIMIT,
} from "./error-report-settings.ts";

const base = {
  honeypotFilled: false,
  duplicate: false,
  recentCount: 0,
  dailyCount: 0,
};

describe("decideReportIntake", () => {
  it("ふつうの報告は保存する", () => {
    expect(decideReportIntake(base)).toBe("store");
    expect(
      decideReportIntake({
        ...base,
        recentCount: REPORT_BURST_LIMIT - 1,
        dailyCount: REPORT_DAILY_LIMIT - 1,
      })
    ).toBe("store");
  });

  it("ハニーポットが埋まったもの・同じ本文の二度目は、保存せずに受け付けたことにする", () => {
    expect(decideReportIntake({ ...base, honeypotFilled: true })).toBe(
      "ignore"
    );
    expect(decideReportIntake({ ...base, duplicate: true })).toBe("ignore");
    // 上限に達していても、二度押しには「受け付けた」と返す。
    expect(
      decideReportIntake({
        ...base,
        duplicate: true,
        recentCount: REPORT_BURST_LIMIT,
      })
    ).toBe("ignore");
  });

  it("短い時間の上限か、1日の上限に達したら断る", () => {
    expect(
      decideReportIntake({ ...base, recentCount: REPORT_BURST_LIMIT })
    ).toBe("busy");
    expect(
      decideReportIntake({ ...base, dailyCount: REPORT_DAILY_LIMIT })
    ).toBe("busy");
  });
});

describe("intakeWindows", () => {
  it("数える時間の始まりを返す", () => {
    const now = new Date("2026-12-11T03:00:00Z");
    expect(intakeWindows(now)).toEqual({
      burstSince: new Date("2026-12-11T02:50:00Z"),
      daySince: new Date("2026-12-10T03:00:00Z"),
      duplicateSince: new Date("2026-12-10T03:00:00Z"),
    });
  });
});
