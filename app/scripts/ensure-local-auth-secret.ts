/**
 * ローカルの `.env` に BETTER_AUTH_SECRET がなければ、ランダムな値で足す。
 *
 *   node scripts/ensure-local-auth-secret.ts
 *
 * ビルドしたものを手元で動かす（`vite preview`）には、この secret が要る。
 * `pnpm db:seed` も、先にこれを実行する（ローカル用の管理者の2要素認証の鍵を、
 * この secret で暗号にして入れるため。db/seed/local-admin.ts）。開発サーバー
 * （`pnpm dev`）も、`.env` にあればこの値を使う。通しのテスト（`pnpm test:e2e`）も
 * 起動の前に実行する。CI でも、毎回ここで作る。
 * 値は表示しない。すでにあるときは何もしない。
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { appendEnvLine, hasEnvKey } from "#src/lib/local-env.ts";

const KEY = "BETTER_AUTH_SECRET";
const envPath = fileURLToPath(new URL("../.env", import.meta.url));

const content = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
if (!hasEnvKey(content, KEY)) {
  const value = randomBytes(32).toString("hex");
  writeFileSync(envPath, appendEnvLine(content, KEY, value), { mode: 0o600 });
  console.log(`.env に ${KEY} を足しました（ローカル用のランダムな値）。`);
}
