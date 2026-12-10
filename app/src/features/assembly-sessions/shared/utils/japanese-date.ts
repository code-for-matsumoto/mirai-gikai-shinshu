/**
 * 日付は、タイムゾーンで日がずれないよう `YYYY-MM-DD` の文字列で持つ。
 * ここの関数は Date のタイムゾーンを使わず、文字列と数値だけで計算する。
 */

/** 元号と、その始まりの日。新しい順に並べる。 */
const ERAS = [
  { name: "令和", start: "2019-05-01" },
  { name: "平成", start: "1989-01-08" },
  { name: "昭和", start: "1926-12-25" },
] as const;

export type JapaneseEraYear = {
  era: (typeof ERAS)[number]["name"];
  year: number;
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeapYear ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** `YYYY-MM-DD` の形で、暦にある日付か（2月30日などを弾く）。 */
export function isIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return (
    month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
  );
}

/**
 * `YYYY-MM-DD` の日付を、元号と年に直す。
 * 日付として読めないか、昭和より前なら null を返す。
 */
export function toJapaneseEraYear(isoDate: string): JapaneseEraYear | null {
  if (!isIsoDate(isoDate)) {
    return null;
  }
  const era = ERAS.find((candidate) => candidate.start <= isoDate);
  if (!era) {
    return null;
  }
  const year = Number(isoDate.slice(0, 4)) - Number(era.start.slice(0, 4)) + 1;
  return { era: era.name, year };
}

/** 「令和8年」「令和元年」の形にする。 */
export function formatJapaneseEraYear({ era, year }: JapaneseEraYear): string {
  return `${era}${year === 1 ? "元" : year}年`;
}

/**
 * `YYYY-MM-DD` の日付を「令和8年11月26日」の形にする。
 * 日付として読めないか、昭和より前ならそのまま返す。
 */
export function formatJapaneseDate(isoDate: string): string {
  const eraYear = toJapaneseEraYear(isoDate);
  if (!eraYear) {
    return isoDate;
  }
  const month = Number(isoDate.slice(5, 7));
  const day = Number(isoDate.slice(8, 10));
  return `${formatJapaneseEraYear(eraYear)}${month}月${day}日`;
}
