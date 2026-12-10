import { accountTable, userTable } from "@auth-schema";
import { hashPassword } from "better-auth/crypto";
import { defineSeed } from "void/seed";
import type { smokeChecks } from "./schema.ts";
import { seedSampleBills } from "./seed/sample-bills.ts";
import { seedSamplePetitions } from "./seed/sample-petitions.ts";
import { seedSampleRoster } from "./seed/sample-roster.ts";
import { seedSampleExplanations } from "./seed/sample-explanations.ts";

/**
 * ローカル開発用の初期データ。`void db seed` はローカルの DB を作り直す。
 * 管理者のメールとパスワードは、ローカルでしか使わない固定値。
 */
const LOCAL_ADMIN = {
  id: "local-admin",
  name: "ローカル管理者",
  email: "admin@example.com",
  password: "local-admin-password",
};

export default defineSeed<{
  smokeChecks: typeof smokeChecks;
  userTable: typeof userTable;
  accountTable: typeof accountTable;
}>(async ({ db, schema }) => {
  await db.insert(schema.smokeChecks).values({
    source: "seed",
    note: "初期データ",
  });

  // 公開ページを確かめるための会期と議案（db/seed/sample-bills.ts）。
  await seedSampleBills(db);
  // 架空の請願・陳情（db/seed/sample-petitions.ts）。会期は上の議案の初期データのもの。
  await seedSamplePetitions(db);
  // 解説と訂正の見本（db/seed/sample-explanations.ts）。
  await seedSampleExplanations(db, LOCAL_ADMIN);

  // 名簿の公開ページを確かめるための、架空の名簿（db/seed/sample-roster.ts）。
  await seedSampleRoster(db);

  const now = new Date();
  await db.insert(userTable).values({
    id: LOCAL_ADMIN.id,
    name: LOCAL_ADMIN.name,
    email: LOCAL_ADMIN.email,
    emailVerified: true,
    role: "admin",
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
});
