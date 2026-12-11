import {
  CHAT_SESSION_DAILY_LIMIT,
  CHAT_SESSION_HOURLY_LIMIT,
  CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD,
  CHAT_SITE_DAILY_REQUEST_LIMIT,
  CHAT_SITE_PER_MINUTE_LIMIT,
  CHAT_UNKNOWN_COST_MICRO_USD,
} from "./chat-settings.ts";

/**
 * 上限を判断するための数（chat_requests から数える）。上限で断った質問（refused）は、
 * siteTodayRefused のほかには数えない（断った分で、さらに断られないように）。
 */
export type ChatUsageCounts = {
  /** この匿名のセッションの、直近1時間の質問の数。 */
  sessionLastHour: number;
  /** この匿名のセッションの、直近24時間の質問の数。 */
  sessionLastDay: number;
  /** サイト全体の、直近1分の質問の数。 */
  siteLastMinute: number;
  /** サイト全体の、今日（日本時間）の質問の数。 */
  siteToday: number;
  /** サイト全体の、今日の費用の目安の合計（分かっている分。100万分の1ドル）。 */
  siteTodayKnownCostMicroUsd: number;
  /** サイト全体の、今日の質問のうち、費用の分からないものの数。 */
  siteTodayUnknownCostCount: number;
  /** サイト全体の、今日の上限で断った質問の数（ほかの数には入れない）。 */
  siteTodayRefused: number;
};

/**
 * 上限で断る理由。
 * - session_hourly / session_daily: この人（匿名のセッション）の回数の上限
 * - site_busy: サイト全体で、短い時間に質問が集まった
 * - site_daily: サイト全体の、今日の回数か費用の上限
 */
export type ChatLimitReason =
  | "session_hourly"
  | "session_daily"
  | "site_busy"
  | "site_daily";

export type ChatIntakeDecision =
  | { ok: true }
  | { ok: false; reason: ChatLimitReason; retryAfterSeconds: number };

/** 今日の費用の目安（費用の分からない質問は、1回あたりの見込みで数える）。 */
export function estimateTodayCostMicroUsd(counts: ChatUsageCounts): number {
  return (
    counts.siteTodayKnownCostMicroUsd +
    counts.siteTodayUnknownCostCount * CHAT_UNKNOWN_COST_MICRO_USD
  );
}

/**
 * いまの質問を受け付けるかを決める。サイト全体の上限を先に見る（どの人も
 * 送れないときは、そう知らせるため）。
 * secondsUntilJapanMidnight は、日本時間の次の0時までの秒数（Retry-After に使う）。
 */
export function decideChatIntake(
  counts: ChatUsageCounts,
  secondsUntilJapanMidnight: number
): ChatIntakeDecision {
  if (
    counts.siteToday >= CHAT_SITE_DAILY_REQUEST_LIMIT ||
    estimateTodayCostMicroUsd(counts) >= CHAT_SITE_DAILY_COST_LIMIT_MICRO_USD
  ) {
    return {
      ok: false,
      reason: "site_daily",
      retryAfterSeconds: Math.max(60, secondsUntilJapanMidnight),
    };
  }
  if (counts.siteLastMinute >= CHAT_SITE_PER_MINUTE_LIMIT) {
    return { ok: false, reason: "site_busy", retryAfterSeconds: 60 };
  }
  if (counts.sessionLastDay >= CHAT_SESSION_DAILY_LIMIT) {
    return {
      ok: false,
      reason: "session_daily",
      retryAfterSeconds: 24 * 60 * 60,
    };
  }
  if (counts.sessionLastHour >= CHAT_SESSION_HOURLY_LIMIT) {
    return { ok: false, reason: "session_hourly", retryAfterSeconds: 60 * 60 };
  }
  return { ok: true };
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 日本時間の今日の0時（UTC の ISO 8601、秒まで）と、次の0時までの秒数。 */
export function japanDayWindow(now: Date): {
  startedFrom: string;
  secondsUntilNextDay: number;
} {
  const jst = now.getTime() + JST_OFFSET_MS;
  const startJst = Math.floor(jst / DAY_MS) * DAY_MS;
  const start = new Date(startJst - JST_OFFSET_MS);
  return {
    startedFrom: start.toISOString().replace(/\.\d{3}Z$/, "Z"),
    secondsUntilNextDay: Math.ceil((startJst + DAY_MS - jst) / 1000),
  };
}
