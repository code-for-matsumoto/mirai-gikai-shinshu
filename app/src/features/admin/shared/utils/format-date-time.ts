const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * DB の時刻（UTC の `2026-12-10T05:00:00Z`）を、日本時間の「12月10日 14:00」の形にする。
 * 年が今年（now の年、日本時間）と違うときは「2025年12月10日 14:00」にする。
 * 実行環境のタイムゾーンに依存しない。読めない値はそのまま返す。
 */
export function formatJapanDateTime(isoUtc: string, now: Date): string {
  const time = Date.parse(isoUtc);
  if (Number.isNaN(time)) {
    return isoUtc;
  }
  const jst = new Date(time + JST_OFFSET_MS);
  const thisYear = new Date(now.getTime() + JST_OFFSET_MS).getUTCFullYear();
  const minutes = String(jst.getUTCMinutes()).padStart(2, "0");
  const year =
    jst.getUTCFullYear() === thisYear ? "" : `${jst.getUTCFullYear()}年`;
  return `${year}${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日 ${jst.getUTCHours()}:${minutes}`;
}
