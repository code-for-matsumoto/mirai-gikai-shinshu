/**
 * ローカル用の管理者（`pnpm db:seed` が入れる admin@example.com）で
 * ログインするときの、認証アプリのコード（6桁）を出す。
 *
 *   pnpm admin:local-totp
 *
 * 鍵は、ローカルでしか使わない固定値（db/seed/local-admin-account.ts）。
 * デプロイ先の管理者のコードは出せない（鍵は本人の認証アプリにだけある）。
 */
import { LOCAL_ADMIN } from "../db/seed/local-admin-account.ts";
import { generateTotpCode } from "../e2e/support/totp.ts";

const PERIOD_SECONDS = 30;
const now = Date.now();
const secondsLeft = PERIOD_SECONDS - (Math.floor(now / 1000) % PERIOD_SECONDS);

console.log(`${LOCAL_ADMIN.email} の認証アプリのコード`);
console.log(generateTotpCode(LOCAL_ADMIN.totpSecret, now));
console.log(
  `あと ${secondsLeft} 秒使えます（過ぎたら、もう一度実行してください）。`
);
