import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "void/client";

/**
 * ログインの画面で使う、Better Auth のクライアント。`void/client` の `auth` に、
 * ログインのときの2要素認証の確かめ（twoFactor.verifyTotp・verifyBackupCode）を足したもの。
 * 2要素認証の設定（有効にする・外す）は、ここからではなく管理画面の action で行う。
 */
export const adminAuthClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [twoFactorClient()],
});
