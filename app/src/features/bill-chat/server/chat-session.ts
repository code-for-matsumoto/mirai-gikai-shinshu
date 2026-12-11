import {
  CHAT_ENDPOINT,
  CHAT_SESSION_COOKIE_NAME,
  CHAT_SESSION_MAX_AGE_SECONDS,
} from "../shared/utils/chat-settings.ts";

/*
 * AI チャットの匿名のセッション。回数の上限を数える鍵としてだけ使う。
 *
 * - 値は推測できない乱数（32バイト）。POST /api/chat の応答でだけ発行する
 *   （公開ページの応答には Set-Cookie を付けない。エッジキャッシュが効かなくなるため）
 * - HttpOnly・Secure・SameSite=Strict。Path は /api/chat に絞り、ほかのページには送らせない
 * - DB には、値そのものではなく SHA-256 のハッシュを置き、24時間で消す
 * - 保存した会話（chat_requests）の行にもハッシュを置くが、24時間で消すので、会話を
 *   まとめる鍵には使わない（会話ごとの乱数 conversation_id を使う）
 */

/** 値の形（32バイトを base64url にしたもの。43文字）。 */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Cookie の見出しから、チャットのセッションの値を読む。なければ・形が違えば null。 */
export function readChatSessionToken(
  cookieHeader: string | undefined
): string | null {
  if (!cookieHeader) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CHAT_SESSION_COOKIE_NAME) {
      const value = rest.join("=");
      return TOKEN_PATTERN.test(value) ? value : null;
    }
  }
  return null;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** 新しいセッションの値を作る。 */
export function createChatSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

/** DB に置く、セッションの値のハッシュ（SHA-256 の16進、64文字）。 */
export async function hashChatSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** 応答に付ける Set-Cookie の値。 */
export function buildChatSessionCookie(token: string): string {
  return [
    `${CHAT_SESSION_COOKIE_NAME}=${token}`,
    `Path=${CHAT_ENDPOINT}`,
    `Max-Age=${CHAT_SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ].join("; ");
}
