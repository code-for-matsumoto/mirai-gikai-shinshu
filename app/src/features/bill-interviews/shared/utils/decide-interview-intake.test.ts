import { describe, expect, it } from "vitest";
import {
  decideInterviewAiIntake,
  decideInterviewSubmitIntake,
  estimateInterviewTodayCostMicroUsd,
  type InterviewUsageCounts,
} from "./decide-interview-intake.ts";
import {
  INTERVIEW_SESSION_DAILY_LIMIT,
  INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT,
  INTERVIEW_SESSION_HOURLY_LIMIT,
  INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD,
  INTERVIEW_SITE_DAILY_REQUEST_LIMIT,
  INTERVIEW_SITE_DAILY_SUBMIT_LIMIT,
  INTERVIEW_SITE_PER_MINUTE_LIMIT,
  INTERVIEW_UNKNOWN_COST_MICRO_USD,
} from "./interview-settings.ts";

const ZERO: InterviewUsageCounts = {
  sessionLastHour: 0,
  sessionLastDay: 0,
  sessionSubmitsLastDay: 0,
  siteLastMinute: 0,
  siteToday: 0,
  siteTodaySubmits: 0,
  siteTodayKnownCostMicroUsd: 0,
  siteTodayUnknownCostCount: 0,
};

const ai = (counts: Partial<InterviewUsageCounts>) =>
  decideInterviewAiIntake({ ...ZERO, ...counts }, 3600);
const submit = (counts: Partial<InterviewUsageCounts>) =>
  decideInterviewSubmitIntake({ ...ZERO, ...counts }, 3600);

describe("decide-interview-intake", () => {
  it("上限の手前では受け付ける", () => {
    expect(
      ai({
        sessionLastHour: INTERVIEW_SESSION_HOURLY_LIMIT - 1,
        siteLastMinute: INTERVIEW_SITE_PER_MINUTE_LIMIT - 1,
      })
    ).toEqual({ ok: true });
    expect(
      submit({
        sessionSubmitsLastDay: INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT - 1,
      })
    ).toEqual({ ok: true });
  });

  it("AI の呼び出しの上限: サイト全体の今日の数・費用、1分の数、セッションの1日・1時間", () => {
    expect(ai({ siteToday: INTERVIEW_SITE_DAILY_REQUEST_LIMIT })).toEqual({
      ok: false,
      reason: "site_daily",
      retryAfterSeconds: 3600,
    });
    expect(
      ai({
        siteTodayKnownCostMicroUsd: INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD,
      })
    ).toMatchObject({ reason: "site_daily" });
    expect(ai({ siteLastMinute: INTERVIEW_SITE_PER_MINUTE_LIMIT })).toEqual({
      ok: false,
      reason: "site_busy",
      retryAfterSeconds: 60,
    });
    expect(ai({ sessionLastDay: INTERVIEW_SESSION_DAILY_LIMIT })).toMatchObject(
      { reason: "session_daily" }
    );
    expect(
      ai({ sessionLastHour: INTERVIEW_SESSION_HOURLY_LIMIT })
    ).toMatchObject({ reason: "session_hourly", retryAfterSeconds: 3600 });
  });

  it("費用の分からない呼び出しは、見込みの額で数える", () => {
    expect(
      estimateInterviewTodayCostMicroUsd({
        ...ZERO,
        siteTodayKnownCostMicroUsd: 100,
        siteTodayUnknownCostCount: 2,
      })
    ).toBe(100 + 2 * INTERVIEW_UNKNOWN_COST_MICRO_USD);
  });

  it("送るは、費用の上限では断らず、送る数の上限で断る", () => {
    expect(
      submit({
        siteTodayKnownCostMicroUsd: INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD,
        siteToday: INTERVIEW_SITE_DAILY_REQUEST_LIMIT,
      })
    ).toEqual({ ok: true });
    expect(
      submit({ siteTodaySubmits: INTERVIEW_SITE_DAILY_SUBMIT_LIMIT })
    ).toMatchObject({ reason: "site_daily" });
    expect(
      submit({ sessionSubmitsLastDay: INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT })
    ).toMatchObject({ reason: "session_daily" });
  });
});
