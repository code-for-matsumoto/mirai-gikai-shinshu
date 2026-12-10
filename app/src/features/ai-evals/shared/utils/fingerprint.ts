/** 目印に使う、SHA-256 の16進の先頭の長さ。 */
const FINGERPRINT_LENGTH = 12;

/**
 * 文の目印（SHA-256 の16進の先頭12文字）。プロンプトや採点の基準を結果に残さずに、
 * どれで評価したかを見分けるために使う。
 */
export async function fingerprint(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, FINGERPRINT_LENGTH);
}
