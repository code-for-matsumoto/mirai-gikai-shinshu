import { describe, expect, it } from "vitest";
import {
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HOURLY_LIMIT,
  CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD,
  CHAT_SITE_DAILY_REQUEST_LIMIT,
  CHAT_SITE_PER_MINUTE_LIMIT,
  CHAT_UNKNOWN_COST_MICRO_USD,
} from "./chat-settings.ts";
import {
  type ChatUsageCounts,
  decideChatIntake,
  japanDayWindow,
} from "./decide-chat-intake.ts";

const NONE: ChatUsageCounts = {
  sessionLastHour: 0,
  sessionLastDay: 0,
  siteLastMinute: 0,
  siteToday: 0,
  siteTodayKnownCostMicroUsd: 0,
  siteTodayUnknownCostCount: 0,
  siteTodayRefused: 0,
};

describe("decideChatIntake", () => {
  it("どの上限にも達していなければ受け付ける", () => {
    expect(decideChatIntake(NONE, 3600)).toEqual({ ok: true });
    expect(
      decideChatIntake(
        { ...NONE, sessionLastHour: CHAT_SESSION_HOURLY_LIMIT - 1 },
        3600
      )
    ).toEqual({ ok: true });
  });

  it("セッションの1時間・24時間の上限", () => {
    expect(
      decideChatIntake(
        { ...NONE, sessionLastHour: CHAT_SESSION_HOURLY_LIMIT },
        3600
      )
    ).toEqual({ ok: false, reason: "session_hourly", retryAfterSeconds: 3600 });
    expect(
      decideChatIntake(
        { ...NONE, sessionLastDay: CHAT_SESSION_DAILY_LIMIT },
        3600
      )
    ).toEqual({
      ok: false,
      reason: "session_daily",
      retryAfterSeconds: 86400,
    });
  });

  it("断った質問の数は、判断に使わない", () => {
    expect(
      decideChatIntake({ ...NONE, siteTodayRefused: 100_000 }, 3600)
    ).toEqual({ ok: true });
  });

  it("サイト全体の1分の上限", () => {
    expect(
      decideChatIntake(
        { ...NONE, siteLastMinute: CHAT_SITE_PER_MINUTE_LIMIT },
        3600
      )
    ).toEqual({ ok: false, reason: "site_busy", retryAfterSeconds: 60 });
  });

  it("サイト全体の今日の回数と費用の上限は、次の0時まで待たせる。セッションより先に見る", () => {
    expect(
      decideChatIntake(
        {
          ...NONE,
          siteToday: CHAT_SITE_DAILY_REQUEST_LIMIT,
          sessionLastHour: CHAT_SESSION_HOURLY_LIMIT,
        },
        5000
      )
    ).toEqual({ ok: false, reason: "site_daily", retryAfterSeconds: 5000 });
    expect(
      decideChatIntake(
        {
          ...NONE,
          siteTodayKnownCostMicroUsd: CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD,
        },
        10
      )
    ).toEqual({ ok: false, reason: "site_daily", retryAfterSeconds: 60 });
  });

  it("費用の分からない質問は、1回あたりの見込みで数える", () => {
    const unknown = Math.ceil(
      CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD / CHAT_UNKNOWN_COST_MICRO_USD
    );
    expect(
      decideChatIntake({ ...NONE, siteTodayUnknownCostCount: unknown }, 3600)
    ).toMatchObject({ ok: false, reason: "site_daily" });
    expect(
      decideChatIntake(
        { ...NONE, siteTodayUnknownCostCount: unknown - 1 },
        3600
      )
    ).toEqual({ ok: true });
  });
});

describe("japanDayWindow", () => {
  it("日本時間の今日の0時と、次の0時までの秒数", () => {
    expect(japanDayWindow(new Date("2026-12-11T03:00:00.500Z"))).toEqual({
      startedFrom: "2026-12-10T15:00:00Z",
      secondsUntilNextDay: 12 * 60 * 60,
    });
  });

  it("日本時間の0時ちょうどの前後", () => {
    expect(japanDayWindow(new Date("2026-12-10T14:59:59Z"))).toEqual({
      startedFrom: "2026-12-09T15:00:00Z",
      secondsUntilNextDay: 1,
    });
    expect(japanDayWindow(new Date("2026-12-10T15:00:00Z")).startedFrom).toBe(
      "2026-12-10T15:00:00Z"
    );
  });
});
