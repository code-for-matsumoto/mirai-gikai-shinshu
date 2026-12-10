import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { accountTable, twoFactorTable, userTable } from "@auth-schema";
import { hashPassword, symmetricEncrypt } from "better-auth/crypto";
import type { SqliteSeedContext } from "void/seed";
import { readEnvValue } from "#src/lib/local-env.ts";
import { LOCAL_ADMIN } from "./local-admin-account.ts";

// ローカル用の管理者を入れる（値と、デプロイ先で有効にならない理由は local-admin-account.ts）。

/** ローカル用の管理者のバックアップコード（1つのコードは1回だけ使える）。 */
const LOCAL_ADMIN_BACKUP_CODES = Array.from(
  { length: 10 },
  (_, index) => `local-${String(index + 1).padStart(5, "0")}`
);

const AUTH_SECRET_KEY = "BETTER_AUTH_SECRET";

/**
 * ローカルのサーバー（`pnpm dev`・`pnpm preview`）が使う BETTER_AUTH_SECRET を
 * `.env` から読む。2要素認証の秘密の値は、これで暗号にしておかないと、
 * サーバーが読めない。`pnpm db:seed` は、先に `.env` にこの値を用意する
 * （scripts/ensure-local-auth-secret.ts）。
 */
function readLocalAuthSecret(): string {
  const envPath = fileURLToPath(new URL("../../.env", import.meta.url));
  const content = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  const secret = readEnvValue(content, AUTH_SECRET_KEY);
  if (!secret) {
    throw new Error(
      `.env に ${AUTH_SECRET_KEY} がありません。pnpm db:seed で実行してください（先に node scripts/ensure-local-auth-secret.ts が値を足します）。`
    );
  }
  return secret;
}

/** ローカル用の管理者を、2要素認証を有効にした状態で入れる。 */
export async function seedLocalAdmin<TSchema extends Record<string, unknown>>(
  db: SqliteSeedContext<TSchema>["db"]
): Promise<void> {
  const authSecret = readLocalAuthSecret();
  const now = new Date();
  await db.insert(userTable).values({
    id: LOCAL_ADMIN.id,
    name: LOCAL_ADMIN.name,
    email: LOCAL_ADMIN.email,
    emailVerified: true,
    role: "admin",
    twoFactorEnabled: true,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(accountTable).values({
    id: "local-admin-credential",
    accountId: LOCAL_ADMIN.id,
    providerId: "credential",
    userId: LOCAL_ADMIN.id,
    password: await hashPassword(LOCAL_ADMIN.password),
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(twoFactorTable).values({
    id: "local-admin-two-factor",
    userId: LOCAL_ADMIN.id,
    // Better Auth は、ほかの仕組みから持ってきた base32 の鍵を `base32:` を付けて持つ。
    secret: await symmetricEncrypt({
      key: authSecret,
      data: `base32:${LOCAL_ADMIN.totpSecret}`,
    }),
    backupCodes: await symmetricEncrypt({
      key: authSecret,
      data: JSON.stringify(LOCAL_ADMIN_BACKUP_CODES),
    }),
    verified: true,
  });
}
