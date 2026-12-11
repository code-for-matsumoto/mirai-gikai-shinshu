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

/**
 * 上限を判断するための数（interview_requests から数える）。
 * 「AI の呼び出し」は、参加者のための質問と要約（question・summary）。
 */
export type InterviewUsageCounts = {
  /** この匿名のセッションの、直近1時間の AI の呼び出しの数。 */
  sessionLastHour: number;
  /** この匿名のセッションの、直近24時間の AI の呼び出しの数。 */
  sessionLastDay: number;
  /** この匿名のセッションの、直近24時間の「送る」の数。 */
  sessionSubmitsLastDay: number;
  /** サイト全体の、直近1分の AI の呼び出しの数。 */
  siteLastMinute: number;
  /** サイト全体の、今日（日本時間）の AI の呼び出しの数。 */
  siteToday: number;
  /** サイト全体の、今日の「送る」の数。 */
  siteTodaySubmits: number;
  /** サイト全体の、今日の費用の目安の合計（すべての呼び出しの、分かっている分）。 */
  siteTodayKnownCostMicroUsd: number;
  /** サイト全体の、今日の LLM の呼び出しのうち、費用の分からないものの数。 */
  siteTodayUnknownCostCount: number;
};

/**
 * 上限で断る理由。
 * - session_hourly / session_daily: この人（匿名のセッション）の回数の上限
 * - site_busy: サイト全体で、短い時間に呼び出しが集まった
 * - site_daily: サイト全体の、今日の回数か費用の上限
 */
export type InterviewLimitReason =
  | "session_hourly"
  | "session_daily"
  | "site_busy"
  | "site_daily";

export type InterviewIntakeDecision =
  | { ok: true }
  | { ok: false; reason: InterviewLimitReason; retryAfterSeconds: number };

/** 今日の費用の目安（費用の分からない呼び出しは、1回あたりの見込みで数える）。 */
export function estimateInterviewTodayCostMicroUsd(
  counts: InterviewUsageCounts
): number {
  return (
    counts.siteTodayKnownCostMicroUsd +
    counts.siteTodayUnknownCostCount * INTERVIEW_UNKNOWN_COST_MICRO_USD
  );
}

/**
 * AI の呼び出し（次の質問・要約）を受け付けるかを決める。サイト全体の上限を先に見る
 * （どの人も使えないときは、そう知らせるため）。
 * secondsUntilJapanMidnight は、日本時間の次の0時までの秒数（Retry-After に使う）。
 */
export function decideInterviewAiIntake(
  counts: InterviewUsageCounts,
  secondsUntilJapanMidnight: number
): InterviewIntakeDecision {
  if (
    counts.siteToday >= INTERVIEW_SITE_DAILY_REQUEST_LIMIT ||
    estimateInterviewTodayCostMicroUsd(counts) >=
      INTERVIEW_SITE_DAILY_COST_LIMIT_MICRO_USD
  ) {
    return {
      ok: false,
      reason: "site_daily",
      retryAfterSeconds: Math.max(60, secondsUntilJapanMidnight),
    };
  }
  if (counts.siteLastMinute >= INTERVIEW_SITE_PER_MINUTE_LIMIT) {
    return { ok: false, reason: "site_busy", retryAfterSeconds: 60 };
  }
  if (counts.sessionLastDay >= INTERVIEW_SESSION_DAILY_LIMIT) {
    return {
      ok: false,
      reason: "session_daily",
      retryAfterSeconds: 24 * 60 * 60,
    };
  }
  if (counts.sessionLastHour >= INTERVIEW_SESSION_HOURLY_LIMIT) {
    return { ok: false, reason: "session_hourly", retryAfterSeconds: 60 * 60 };
  }
  return { ok: true };
}

/**
 * 「送る」を受け付けるかを決める。費用の上限では断らない（送る前の質問と要約は、
 * 上限の中で作ったもので、送ったあとの確認の費用は小さいため。答え終えた人の回答を
 * 失わないようにする）。
 */
export function decideInterviewSubmitIntake(
  counts: InterviewUsageCounts,
  secondsUntilJapanMidnight: number
): InterviewIntakeDecision {
  if (counts.siteTodaySubmits >= INTERVIEW_SITE_DAILY_SUBMIT_LIMIT) {
    return {
      ok: false,
      reason: "site_daily",
      retryAfterSeconds: Math.max(60, secondsUntilJapanMidnight),
    };
  }
  if (counts.sessionSubmitsLastDay >= INTERVIEW_SESSION_DAILY_SUBMIT_LIMIT) {
    return {
      ok: false,
      reason: "session_daily",
      retryAfterSeconds: 24 * 60 * 60,
    };
  }
  return { ok: true };
}
