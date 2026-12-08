const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * UTC の ISO 8601 文字列を、日本時間の「2026年12月8日 18:24」形式にする。
 * 実行環境のタイムゾーンに依存しない。解釈できない入力はそのまま返す。
 */
export function formatCheckedAt(isoUtc: string): string {
  const time = Date.parse(isoUtc);
  if (Number.isNaN(time)) {
    return isoUtc;
  }
  const jst = new Date(time + JST_OFFSET_MS);
  const minutes = String(jst.getUTCMinutes()).padStart(2, "0");
  return `${jst.getUTCFullYear()}年${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日 ${jst.getUTCHours()}:${minutes}`;
}
