/**
 * 日本時間（UTC+9。夏時間はない）での日付を `YYYY-MM-DD` で返す。
 * サーバー（Workers）のタイムゾーンは UTC なので、Date の地方時を使わない。
 */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function toJapanDate(instant: Date): string {
  return new Date(instant.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * DB の時刻（`2026-12-10T03:00:00Z` の形の UTC）を、日本時間の日付にする。
 * 読めなければ null。
 */
export function isoTimestampToJapanDate(timestamp: string): string | null {
  const instant = new Date(timestamp);
  if (Number.isNaN(instant.getTime())) {
    return null;
  }
  return toJapanDate(instant);
}
