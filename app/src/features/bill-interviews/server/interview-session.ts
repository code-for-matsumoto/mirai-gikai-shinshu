import {
  createChatSessionToken,
  hashChatSessionToken,
} from "#src/features/bill-chat/server/chat-session.ts";
import {
  INTERVIEW_API_PATH,
  INTERVIEW_SESSION_COOKIE_NAME,
  INTERVIEW_SESSION_MAX_AGE_SECONDS,
} from "../shared/utils/interview-settings.ts";

/*
 * AI インタビューの匿名のセッション。回数の上限を数える鍵としてだけ使う
 * （考え方は AI チャットの chat-session.ts と同じ。値の作り方とハッシュは共通のものを使う）。
 *
 * - 値は推測できない乱数（32バイト）。/api/interview/ の応答でだけ発行する
 *   （公開ページの応答には Set-Cookie を付けない。エッジキャッシュが効かなくなるため）
 * - HttpOnly・Secure・SameSite=Strict。Path は /api/interview に絞る
 * - DB には、値そのものではなく SHA-256 のハッシュを、使った量の記録（interview_requests）に
 *   だけ置き、24時間で消す。回答（interview_responses）には置かない
 */

export const createInterviewSessionToken = createChatSessionToken;
export const hashInterviewSessionToken = hashChatSessionToken;

/** 値の形（32バイトを base64url にしたもの。43文字）。 */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** Cookie の見出しから、インタビューのセッションの値を読む。なければ・形が違えば null。 */
export function readInterviewSessionToken(
  cookieHeader: string | undefined
): string | null {
  if (!cookieHeader) {
    return null;
  }
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === INTERVIEW_SESSION_COOKIE_NAME) {
      const value = rest.join("=");
      return TOKEN_PATTERN.test(value) ? value : null;
    }
  }
  return null;
}

/** 応答に付ける Set-Cookie の値。 */
export function buildInterviewSessionCookie(token: string): string {
  return [
    `${INTERVIEW_SESSION_COOKIE_NAME}=${token}`,
    `Path=${INTERVIEW_API_PATH}`,
    `Max-Age=${INTERVIEW_SESSION_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ].join("; ");
}
