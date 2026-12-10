import { defineMiddleware } from "void";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { getAdminPathKind } from "#src/features/auth/shared/utils/admin-path.ts";

/**
 * `/admin` と `/api/admin` の下を、管理者だけに制限する。
 * 個々の loader・action・API で確認を書き忘れても、ここで止まる。
 * 未ログインのとき、画面はログイン画面へ送り、API は 401 を返す。
 */
export default defineMiddleware(async (c, next) => {
  const kind = getAdminPathKind(c.req.path);
  if (kind === "page") {
    requireAdmin(c);
  } else if (kind === "api") {
    requireAdmin(c, { whenSignedOut: "401" });
  }
  await next();
});
