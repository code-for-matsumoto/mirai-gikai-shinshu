/**
 * 認証アプリに読み込ませる `otpauth://totp/...?secret=...` の URI から、
 * 手で入れるための鍵（Base32）を取り出す。読めなければ null。
 */
export function readTotpSecret(uri: string): string | null {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  if (url.protocol !== "otpauth:") {
    return null;
  }
  const secret = url.searchParams.get("secret");
  return secret && /^[A-Z2-7]+=*$/i.test(secret) ? secret.toUpperCase() : null;
}

/** 鍵を4文字ずつに区切る（手で入れるときに読みやすくするため）。 */
export function groupSecret(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
}
