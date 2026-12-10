/**
 * ローカル用の管理者（`pnpm db:seed` が入れる。db/seed/local-admin.ts）。
 * 値は、ローカルでしか使わない固定値。通しのテスト（e2e/support/admin.ts）と
 * `pnpm admin:local-totp`（scripts/show-local-totp.ts）も、ここから読む。
 *
 * 管理者には全員に2要素認証を求めるので、この管理者も、決まった鍵で
 * 2要素認証を有効にした状態で入れる。
 *
 * この値がデプロイ先で有効になることはない。
 * - seed はローカルの DB にだけ入れる（`void db seed` はローカルの DB を作り直す）
 * - デプロイ先の管理者は `pnpm admin:create` か管理画面で作る。2要素認証は、
 *   本人が最初のログインで設定する（鍵は Better Auth が作る）
 * - 鍵は、ローカルの BETTER_AUTH_SECRET で暗号にして DB に入れる。
 *   デプロイ先の secret では読めない
 *
 * ほかのファイルを import しない（node でそのまま動くスクリプトからも読むため）。
 */
export const LOCAL_ADMIN = {
  id: "local-admin",
  name: "ローカル管理者",
  email: "admin@example.com",
  password: "local-admin-password",
  /**
   * 認証アプリの鍵（base32。時間ベース・6桁・30秒）。
   * 手元の認証アプリに入れて使ってもよい。
   */
  totpSecret: "LOCALADMINTOTPSECRETFORDEVONLY23",
} as const;
