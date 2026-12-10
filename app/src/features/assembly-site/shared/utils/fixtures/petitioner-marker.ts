/**
 * 請願者の欄に入れる目印。実物の請願者の名前と住所の代わり（架空のもの）。
 * 切り出した HTML（r08MM-petitions.html）の請願者の欄は「（請願者の欄）」に置き換えてあるので、
 * テストでそこをこの目印に戻し、読み取りの結果・取得記録・DB のどこにも出ないことを確かめる。
 */
export const PETITIONER_MARKER =
  "目印の請願者 長野市見本町1-2-3 見本団体 会長 見本 花子";

/** 目印のうち、どこかに出ていないかを探す部分。 */
export const PETITIONER_MARKER_PARTS = ["目印の請願者", "見本町", "見本 花子"];

/** 切り出した HTML の、請願者の欄（架空の文字）を目印に置き換える。 */
export function withPetitionerMarker(html: string): string {
  return html.replaceAll("（請願者の欄）", PETITIONER_MARKER);
}

/** 文字列（JSON にした値など）に、目印のどれかが入っているか。 */
export function containsPetitionerMarker(text: string): boolean {
  return PETITIONER_MARKER_PARTS.some((part) => text.includes(part));
}
