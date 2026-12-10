/**
 * プレビュー用のトークンを作る。32バイトの乱数を、URL にそのまま入れられる形
 * （base64url、43文字）にする。推測できないよう、暗号用の乱数（crypto.getRandomValues）を使う。
 */
export function generatePreviewToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** URL の中のトークンが、作るトークンの形か（形の違うものは DB に問い合わせない）。 */
export function isPreviewTokenShape(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}
