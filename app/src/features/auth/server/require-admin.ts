import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { type AuthUser, requireAuth } from "void/auth";
import { ADMIN_LOGIN_PATH } from "../shared/utils/admin-path.ts";

type Options = {
  /**
   * 未ログインのときの応答。
   * "redirect"（既定）はログイン画面へ送る。画面の loader と action 向け。
   * "401" は 401 を返す。API 向け。
   */
  whenSignedOut?: "redirect" | "401";
};

/**
 * 管理者としてログインしていなければ止める。管理者でないアカウントは 403。
 * 管理画面の loader と action の先頭で呼び、管理者の情報を受け取る。
 */
export function requireAdmin(c: Context, options: Options = {}): AuthUser {
  const user =
    options.whenSignedOut === "401"
      ? requireAuth(c)
      : requireAuth(c, { throwRedirect: ADMIN_LOGIN_PATH });
  if (user.role !== "admin") {
    throw new HTTPException(403, {
      message: "このページは管理者だけが見られます",
    });
  }
  return user;
}
