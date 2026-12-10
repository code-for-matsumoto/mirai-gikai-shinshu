/**
 * ログインと管理者のアカウントの決まり。auth.ts・管理画面・scripts/create-admin.ts で使う。
 */

/** パスワードの長さ。Better Auth の minPasswordLength・maxPasswordLength にも渡す。 */
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/**
 * ログインの試行回数の制限（同じ IP から、window 秒の間に max 回まで）。
 * 制限が働くのはデプロイ先だけ（Void が、Cloudflare の利用者の IP があるときに有効にする）。
 * 数えた回数は D1 の rateLimit の表に置き、Worker の拠点・isolate をまたいで共有する。
 */
export const SIGN_IN_RATE_LIMIT = { window: 60, max: 5 } as const;

/**
 * rateLimit の行（IP とパスごとに1行）を残す時間。Better Auth は行を消さないので、
 * 取り込みの Workflow の最後に、これより前に使われた行を消す。
 * 回数を数える時間（window）は長くても60秒なので、1日たった行は要らない。
 */
export const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;

/** 1回に消す rateLimit の行の上限。D1 の書き込みを一度に使いすぎないため。 */
export const RATE_LIMIT_PRUNE_LIMIT = 1000;

/**
 * ブラウザから直接は呼ばせない、Better Auth の API のパス。
 * 管理者の追加・停止・パスワードの変更・2要素認証の設定は、管理画面の action から
 * サーバーの中で呼ぶ（最後の1人を停止させない確かめと、操作の記録を必ず通すため）。
 * ここに挙げたパスは、`/api/auth` に直接送ると 404 になる。サーバーの中からの
 * 呼び出し（`getAuth(c).api.*`）には効かない。
 */
export const DISABLED_AUTH_PATHS = [
  // admin プラグイン。管理者の一覧・追加・停止は、管理画面の action で行う。
  "/admin/set-role",
  "/admin/get-user",
  "/admin/create-user",
  "/admin/update-user",
  "/admin/list-users",
  "/admin/list-user-sessions",
  "/admin/ban-user",
  "/admin/unban-user",
  "/admin/impersonate-user",
  "/admin/stop-impersonating",
  "/admin/revoke-user-session",
  "/admin/revoke-user-sessions",
  "/admin/remove-user",
  "/admin/set-user-password",
  "/admin/has-permission",
  // 自分のアカウントの変更。パスワードの変更は管理画面の action で行う。
  // メールでの確認やパスワードの再設定の仕組みはないので、使わない。
  "/update-user",
  "/change-password",
  "/change-email",
  "/delete-user",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/verify-email",
  // 2要素認証の設定は、管理画面の action で行う。
  // ログインのときの確かめ（/two-factor/verify-totp・verify-backup-code）は、ブラウザから呼ぶ。
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
  "/two-factor/get-totp-uri",
  "/two-factor/send-otp",
  "/two-factor/verify-otp",
];
