import { HTTPException } from "hono/http-exception";
import { defineMiddleware } from "void";
import type { Href } from "void/routes";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  ADMIN_ACCOUNT_PATH,
  getAdminPathKind,
  isAllowedBeforePasswordChange,
} from "#src/features/auth/shared/utils/admin-path.ts";

/**
 * `/admin` と `/api/admin` の下を、管理者だけに制限する。
 * 個々の loader・action・API で確認を書き忘れても、ここで止まる。
 * 未ログインのとき、画面はログイン画面へ送り、API は 401 を返す。
 *
 * 仮のパスワードのままの管理者（ほかの管理者が追加した・設定し直した直後）は、
 * パスワードを変えるまで、アカウントの画面のほかは開けない。
 */
export default defineMiddleware(async (c, next) => {
  const kind = getAdminPathKind(c.req.path);
  if (kind === "page") {
    const user = requireAdmin(c);
    if (
      user.mustChangePassword === true &&
      !isAllowedBeforePasswordChange(c.req.path)
    ) {
      return c.redirect(
        `${ADMIN_ACCOUNT_PATH}?notice=must_change_password` as Href,
        c.req.method === "GET" || c.req.method === "HEAD" ? 302 : 303
      );
    }
  } else if (kind === "api") {
    const user = requireAdmin(c, { whenSignedOut: "401" });
    if (user.mustChangePassword === true) {
      throw new HTTPException(403, {
        message: "パスワードを変えてから使ってください",
      });
    }
  }
  await next();
});
