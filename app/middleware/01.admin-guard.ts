import { defineMiddleware } from "void";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  getAdminPathKind,
  isAllowedDuringAccountSetup,
} from "#src/features/auth/shared/utils/admin-path.ts";

/**
 * `/admin` と `/api/admin` の下を、管理者だけに制限する。
 * 個々の loader・action・API で確認を書き忘れても、ここで止まる。
 * 未ログインのとき、画面はログイン画面へ送り、API は 401 を返す。
 *
 * 仮のパスワードのままの管理者（ほかの管理者が追加した・設定し直した直後）と、
 * 2要素認証を有効にしていない管理者は、アカウントの画面で済ませるまで、
 * アカウントの画面のほかは開けない（画面はアカウントの画面へ送り、API は 403）。
 * 判断は requireAdmin（src/features/auth/server/require-admin.ts）がする。
 */
export default defineMiddleware(async (c, next) => {
  const kind = getAdminPathKind(c.req.path);
  if (kind === "page") {
    requireAdmin(c, {
      allowPendingAccountSetup: isAllowedDuringAccountSetup(c.req.path),
    });
  } else if (kind === "api") {
    requireAdmin(c, { whenSignedOut: "401" });
  }
  await next();
});
