import { accountTable, twoFactorTable, userTable } from "@auth-schema";
import { auditLogs } from "@schema";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { eq, sql } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  buildCreateAdminStatements,
  CREATE_ADMIN_SCRIPT_ACTOR_NAME,
} from "./create-admin-statements.ts";

describe("buildCreateAdminStatements", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function run(statements: string[]) {
    for (const statement of statements) {
      await testDb.db.run(sql.raw(statement));
    }
  }

  it("ログインに使える管理者の行を作る", async () => {
    const now = Date.UTC(2026, 11, 10, 3, 0, 0);
    await run(
      buildCreateAdminStatements({
        userId: "user-1",
        accountId: "account-1",
        name: "管理者",
        email: "Admin@Example.com",
        passwordHash: await hashPassword("correct-horse-battery"),
        now,
      })
    );

    const [user] = await testDb.db
      .select()
      .from(userTable)
      .where(eq(userTable.id, "user-1"));
    expect(user).toMatchObject({
      name: "管理者",
      email: "admin@example.com",
      emailVerified: true,
      role: "admin",
    });
    expect(user.createdAt.getTime()).toBe(now);
    // 2要素認証は有効にしない（鍵を入れない）。本人が最初のログインのあと、
    // アカウントの画面で設定する（済ませるまで、ほかの管理画面は使えない）。
    expect(user.twoFactorEnabled).not.toBe(true);
    expect(
      await testDb.db
        .select()
        .from(twoFactorTable)
        .where(eq(twoFactorTable.userId, "user-1"))
    ).toEqual([]);

    const [account] = await testDb.db
      .select()
      .from(accountTable)
      .where(eq(accountTable.userId, "user-1"));
    expect(account).toMatchObject({
      accountId: "user-1",
      providerId: "credential",
    });
    expect(
      await verifyPassword({
        hash: account.password ?? "",
        password: "correct-horse-battery",
      })
    ).toBe(true);

    // 追加したことを、操作の記録に残す（パスワードのハッシュは入れない）。
    const logs = await testDb.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.targetId, "user-1"));
    expect(logs).toMatchObject([
      {
        actorUserId: null,
        actorName: CREATE_ADMIN_SCRIPT_ACTOR_NAME,
        action: "admin_created",
        targetType: "admin",
        targetLabel: "管理者（admin@example.com）",
      },
    ]);
    expect(JSON.stringify(logs)).not.toContain(account.password ?? "-");
  });

  it("引用符を含む名前を、SQL として解釈させない", async () => {
    const name = "O'Brien'); DROP TABLE user; --";
    await run(
      buildCreateAdminStatements({
        userId: "user-2",
        accountId: "account-2",
        name,
        email: "obrien@example.com",
        passwordHash: "hash",
        now: 0,
      })
    );

    const [user] = await testDb.db
      .select()
      .from(userTable)
      .where(eq(userTable.id, "user-2"));
    expect(user.name).toBe(name);
  });

  it("同じメールアドレスの管理者は、2人目を作れない", async () => {
    await expect(
      run(
        buildCreateAdminStatements({
          userId: "user-3",
          accountId: "account-3",
          name: "別の人",
          email: "admin@example.com",
          passwordHash: "hash",
          now: 0,
        })
      )
    ).rejects.toThrow();
  });
});
