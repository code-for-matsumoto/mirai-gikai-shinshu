import { admin, twoFactor } from "better-auth/plugins";
import { defineAuth } from "void/auth";
import {
  DISABLED_AUTH_PATHS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  SIGN_IN_RATE_LIMIT,
} from "#src/features/auth/shared/utils/auth-settings.ts";
import { SITE_NAME } from "#src/lib/site.ts";

// ログインできるのは管理者だけ。利用者による登録は受け付けない。
// 管理者の追加・停止・2要素認証の解除は、管理画面（/admin/users）の action で行う。
// 最初の1人は scripts/create-admin.ts で作る。
export default defineAuth(({ defaults }) => ({
  ...defaults,
  emailAndPassword: {
    ...defaults.emailAndPassword,
    enabled: true,
    disableSignUp: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: MAX_PASSWORD_LENGTH,
  },
  user: {
    additionalFields: {
      // ほかの管理者が決めた仮のパスワードのままのとき true。
      // 立っている間は、管理画面のどこを開いても、パスワードの変更の画面に移す（middleware）。
      mustChangePassword: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
  // ブラウザから直接は呼ばせない API（auth-settings.ts に理由）。
  disabledPaths: DISABLED_AUTH_PATHS,
  rateLimit: {
    // 回数を D1 に置く。既定のメモリでは、Worker の isolate ごとに数えるため、
    // 拠点や isolate が変わると数え直しになる。
    // 有効にするかどうかは決めない（Void が、デプロイ先でだけ有効にする）。
    storage: "database",
    customRules: {
      "/sign-in/email": SIGN_IN_RATE_LIMIT,
    },
  },
  plugins: [
    admin(),
    // 2要素認証（認証アプリの TOTP とバックアップコード）。管理者の全員に求める。
    // 有効にするまでは、アカウントの画面のほかは使えない（requireAdmin。account-setup.ts）。
    // 有効にした管理者は、ログインのときにコードを求められる。
    twoFactor({ issuer: SITE_NAME }),
  ],
}));
