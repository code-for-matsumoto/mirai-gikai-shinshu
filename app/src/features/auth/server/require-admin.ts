import { HTTPException } from "hono/http-exception";
import type { Context } from "hono";
import { type AuthUser, requireAuth } from "void/auth";

export const ADMIN_LOGIN_PATH = "/admin/login";

/**
 * 管理者としてログインしていなければ止める。
 * 未ログインはログイン画面へ送り、管理者でないアカウントは 403 にする。
 * 管理画面の loader と action の先頭で呼ぶ。
 */
export function requireAdmin(c: Context): AuthUser {
  const user = requireAuth(c, { throwRedirect: ADMIN_LOGIN_PATH });
  if (user.role !== "admin") {
    throw new HTTPException(403, {
      message: "このページは管理者だけが見られます",
    });
  }
  return user;
}
