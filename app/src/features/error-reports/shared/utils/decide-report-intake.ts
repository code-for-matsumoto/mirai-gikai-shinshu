import {
  REPORT_BURST_LIMIT,
  REPORT_BURST_WINDOW_MINUTES,
  REPORT_DAILY_LIMIT,
  REPORT_DUPLICATE_WINDOW_HOURS,
} from "./error-report-settings.ts";

/**
 * 受け付けた報告をどうするか。
 * - store: 保存する
 * - ignore: 保存せず、送った人には受け付けたと返す（機械が埋めたハニーポット、
 *   同じ本文の二度目）。受け付けたと返すのは、二度押しした人を困らせないためと、
 *   機械に、どの決まりで止まったかを教えないため
 * - busy: サイト全体の上限に達したので、断る（429）
 *
 * 送った人を見分ける情報（IP アドレスなど）は使わない。
 */
export type ReportIntake = "store" | "ignore" | "busy";

export function decideReportIntake(state: {
  honeypotFilled: boolean;
  /** 同じページへの同じ本文が、決まった時間のうちに保存されているか。 */
  duplicate: boolean;
  /** 直近の短い時間（REPORT_BURST_WINDOW_MINUTES）に保存した件数。 */
  recentCount: number;
  /** 直近24時間に保存した件数。 */
  dailyCount: number;
}): ReportIntake {
  if (state.honeypotFilled || state.duplicate) {
    return "ignore";
  }
  if (
    state.recentCount >= REPORT_BURST_LIMIT ||
    state.dailyCount >= REPORT_DAILY_LIMIT
  ) {
    return "busy";
  }
  return "store";
}

const MINUTE_MS = 60_000;

/** 数える時間の始まり（この時刻より後に保存したものを数える）。 */
export function intakeWindows(now: Date): {
  burstSince: Date;
  daySince: Date;
  duplicateSince: Date;
} {
  const at = (minutes: number) => new Date(now.getTime() - minutes * MINUTE_MS);
  return {
    burstSince: at(REPORT_BURST_WINDOW_MINUTES),
    daySince: at(24 * 60),
    duplicateSince: at(REPORT_DUPLICATE_WINDOW_HOURS * 60),
  };
}
