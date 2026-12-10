import { twoFactorTable, userTable } from "@auth-schema";
import { auditLogs } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  cancelTwoFactorSetup,
  findTwoFactorStatus,
  markPasswordChanged,
} from "./account-repository.ts";

const testDb: TestDb = await createTestDb();
const { db } = testDb;

afterAll(async () => {
  await testDb.dispose();
});

const ME = { id: "me", name: "管理者", email: "me@example.com" };

beforeEach(async () => {
  await db.delete(auditLogs);
  await db.delete(userTable);
  const now = new Date();
  await db.insert(userTable).values({
    ...ME,
    emailVerified: true,
    role: "admin",
    mustChangePassword: true,
    createdAt: now,
    updatedAt: now,
  });
});

describe("markPasswordChanged", () => {
  test("仮のパスワードの印を外し、変えた事実だけを記録する", async () => {
    await markPasswordChanged(db, ME);

    const [user] = await db
      .select({ mustChangePassword: userTable.mustChangePassword })
      .from(userTable)
      .where(eq(userTable.id, ME.id));
    expect(user.mustChangePassword).toBe(false);
    expect(await db.select().from(auditLogs)).toMatchObject([
      {
        actorUserId: "me",
        action: "password_changed",
        targetType: "admin",
        targetId: "me",
        targetLabel: "管理者（me@example.com）",
      },
    ]);
  });
});

describe("findTwoFactorStatus と cancelTwoFactorSetup", () => {
  test("有効にしていなければ、どちらも false", async () => {
    expect(await findTwoFactorStatus(db, ME.id)).toEqual({
      enabled: false,
      pendingSetup: false,
    });
  });

  test("始めて確かめていない設定は、取りやめられる", async () => {
    await db.insert(twoFactorTable).values({
      id: "tf-me",
      secret: "s",
      backupCodes: "c",
      userId: ME.id,
      verified: false,
    });

    expect(await findTwoFactorStatus(db, ME.id)).toEqual({
      enabled: false,
      pendingSetup: true,
    });

    await cancelTwoFactorSetup(db, ME.id);

    expect(await findTwoFactorStatus(db, ME.id)).toEqual({
      enabled: false,
      pendingSetup: false,
    });
  });

  test("有効にした設定は、取りやめの対象にしない", async () => {
    await db
      .update(userTable)
      .set({ twoFactorEnabled: true })
      .where(eq(userTable.id, ME.id));
    await db.insert(twoFactorTable).values({
      id: "tf-me",
      secret: "s",
      backupCodes: "c",
      userId: ME.id,
      verified: true,
    });

    await cancelTwoFactorSetup(db, ME.id);

    expect(await findTwoFactorStatus(db, ME.id)).toEqual({
      enabled: true,
      pendingSetup: false,
    });
  });
});
