import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { type AuthUser, requireAuth } from "void/auth";
import {
  accountSetupNotice,
  accountSetupRefusal,
  findPendingAccountSetup,
} from "../shared/utils/account-setup.ts";
import {
  ADMIN_ACCOUNT_PATH,
  ADMIN_LOGIN_PATH,
} from "../shared/utils/admin-path.ts";
import { isActiveAdmin } from "../shared/utils/is-active-admin.ts";

type Options = {
  /**
   * 未ログインのときの応答。
   * "redirect"（既定）はログイン画面へ送る。画面の loader と action 向け。
   * "401" は 401 を返す。API 向け。
   * アカウントの画面で済ませることが残っているときも、"redirect" はアカウントの画面へ
   * 送り、"401" は 403 を返す。
   */
  whenSignedOut?: "redirect" | "401";
  /**
   * 仮のパスワードのまま・2要素認証を有効にしていない管理者も通す。
   * アカウントの画面（/admin/account）の loader と action だけが使う。
   */
  allowPendingAccountSetup?: boolean;
};

/**
 * 管理者としてログインしていなければ止める。管理者でないアカウントと、
 * 停止された管理者は 403。
 * 管理画面の loader と action の先頭で呼び、管理者の情報を受け取る。
 *
 * 停止すると、その人のセッションは消える（suspendAdmin）ので、ふつうは
 * ログインしていない扱いになる。ここでも停止を確かめるのは、停止とほぼ同時に
 * 届いたリクエストも通さないため。
 *
 * 仮のパスワードのままの管理者と、2要素認証を有効にしていない管理者は、
 * アカウントの画面で済ませるまで通さない（account-setup.ts）。
 * middleware/01.admin-guard.ts も同じ確かめをするが、ミドルウェアの対象から
 * 外れても守られるように、ここでも確かめる。
 */
export function requireAdmin(c: Context, options: Options = {}): AuthUser {
  const forApi = options.whenSignedOut === "401";
  const user = forApi
    ? requireAuth(c)
    : requireAuth(c, { throwRedirect: ADMIN_LOGIN_PATH });
  if (!isActiveAdmin(user)) {
    throw new HTTPException(403, {
      message: "このページは管理者だけが見られます",
    });
  }
  if (options.allowPendingAccountSetup !== true) {
    const pending = findPendingAccountSetup(user);
    if (pending) {
      if (forApi) {
        throw new HTTPException(403, { message: accountSetupRefusal(pending) });
      }
      const status =
        c.req.method === "GET" || c.req.method === "HEAD" ? 302 : 303;
      throw new HTTPException(status, {
        res: c.redirect(
          `${ADMIN_ACCOUNT_PATH}?notice=${accountSetupNotice(pending)}`,
          status
        ),
      });
    }
  }
  return user;
}
