import { isAPIError } from "better-auth/api";
import type { getAuth } from "void/auth";

/**
 * Better Auth の API（`getAuth(c).api`）。plugin の API（2要素認証・admin）の型つき。
 * 画面の action で `getAuth(c).api` を受け取り、feature の関数に渡す。
 */
export type AuthApi = ReturnType<typeof getAuth>["api"];

/**
 * Better Auth の API が投げたエラーの種類（`INVALID_PASSWORD` など）。
 * Better Auth のエラーでなければ null。
 */
export function authErrorCode(error: unknown): string | null {
  if (!isAPIError(error)) {
    return null;
  }
  const code = (error.body as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : null;
}
