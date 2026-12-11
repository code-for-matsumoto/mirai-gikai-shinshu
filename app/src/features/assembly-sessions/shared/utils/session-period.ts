import { formatJapaneseDate, isIsoDate } from "./japanese-date.ts";

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

function toUtcTime(isoDate: string): number {
  return Date.UTC(
    Number(isoDate.slice(0, 4)),
    Number(isoDate.slice(5, 7)) - 1,
    Number(isoDate.slice(8, 10))
  );
}

/** `YYYY-MM-DD` の曜日（「木」など）。日付として読めなければ null。 */
export function weekdayOf(isoDate: string): string | null {
  if (!isIsoDate(isoDate)) {
    return null;
  }
  return WEEKDAYS[new Date(toUtcTime(isoDate)).getUTCDay()];
}

/** 「12月11日（金）」の形にする。年は書かない。 */
export function formatMonthDayWithWeekday(isoDate: string): string {
  const weekday = weekdayOf(isoDate);
  if (weekday === null) {
    return isoDate;
  }
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  return `${month}月${day}日（${weekday}）`;
}

/** 開会日から閉会日までの日数（両端を含む）。県議会の「会期16日間」と同じ数え方。 */
export function countSessionDays(openedOn: string, closedOn: string): number {
  return (
    Math.round((toUtcTime(closedOn) - toUtcTime(openedOn)) / 86_400_000) + 1
  );
}

/**
 * 会期の進み具合（0〜100 の整数の百分率）。トップの「いま開かれている定例会」の帯の、
 * 見た目だけの棒の長さに使う（数字は文字でも書いてあるので、棒は読み上げない）。
 * 今日が会期の何日目か（dayOfSession）と、会期の日数から求める。日数が 0 以下なら 0。
 */
export function sessionProgressPercent(
  dayOfSession: number,
  totalDays: number
): number {
  if (totalDays <= 0) {
    return 0;
  }
  const percent = Math.round((dayOfSession / totalDays) * 100);
  return Math.min(100, Math.max(0, percent));
}

/**
 * 会期を「令和8年11月26日〜12月11日（16日間）」の形にする。
 * 閉会日が決まっていなければ「令和8年11月26日から」、開会日もなければ null。
 * 閉会日が開会日と同じ年なら、閉会日の年を省く。
 */
export function formatSessionPeriod(period: {
  openedOn: string | null;
  closedOn: string | null;
}): string | null {
  const { openedOn, closedOn } = period;
  if (openedOn === null || !isIsoDate(openedOn)) {
    return null;
  }
  const opened = formatJapaneseDate(openedOn);
  if (closedOn === null || !isIsoDate(closedOn)) {
    return `${opened}から`;
  }
  const closed =
    closedOn.slice(0, 4) === openedOn.slice(0, 4)
      ? `${Number(closedOn.slice(5, 7))}月${Number(closedOn.slice(8, 10))}日`
      : formatJapaneseDate(closedOn);
  return `${opened}〜${closed}（${countSessionDays(openedOn, closedOn)}日間）`;
}
