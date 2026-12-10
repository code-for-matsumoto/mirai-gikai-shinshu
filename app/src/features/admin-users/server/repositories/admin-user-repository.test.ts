import { sessionTable, twoFactorTable, userTable } from "@auth-schema";
import { auditLogs } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { findTwoFactorStatus } from "#src/features/auth/server/repositories/account-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  countActiveAdmins,
  findAdminUsers,
  markTemporaryPassword,
  resetAdminTwoFactor,
  resumeAdmin,
  suspendAdmin,
} from "./admin-user-repository.ts";

const testDb: TestDb = await createTestDb();
const { db } = testDb;

afterAll(async () => {
  await testDb.dispose();
});

async function insertAdmin(
  id: string,
  options: { banned?: boolean | null; role?: string } = {}
) {
  const now = new Date();
  await db.insert(userTable).values({
    id,
    name: `管理者${id}`,
    email: `${id}@example.com`,
    emailVerified: true,
    role: options.role ?? "admin",
    // scripts/create-admin.ts で作った行と同じく、banned が空のこともある。
    banned: options.banned === undefined ? null : options.banned,
    createdAt: now,
    updatedAt: now,
  });
  return { id, name: `管理者${id}`, email: `${id}@example.com` };
}

async function insertSession(userId: string) {
  const now = new Date();
  await db.insert(sessionTable).values({
    id: `session-${userId}-${crypto.randomUUID()}`,
    token: crypto.randomUUID(),
    userId,
    expiresAt: new Date(now.getTime() + 60_000),
    createdAt: now,
    updatedAt: now,
  });
}

async function sessionCount(userId: string): Promise<number> {
  const rows = await db
    .select()
    .from(sessionTable)
    .where(eq(sessionTable.userId, userId));
  return rows.length;
}

beforeEach(async () => {
  await db.delete(auditLogs);
  await db.delete(userTable);
});

describe("suspendAdmin", () => {
  test("停止すると、その人のセッションが消え、記録が残る", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b");
    await insertSession("b");
    await insertSession("a");

    const result = await suspendAdmin(db, { actor, targetId: "b" });

    expect(result).toMatchObject({
      ok: true,
      admin: { id: "b", suspended: true },
    });
    expect(await sessionCount("b")).toBe(0);
    // 操作した人のセッションは消さない。
    expect(await sessionCount("a")).toBe(1);
    const logs = await db.select().from(auditLogs);
    expect(logs).toMatchObject([
      {
        actorUserId: "a",
        actorName: "管理者a",
        action: "admin_suspended",
        targetType: "admin",
        targetId: "b",
        targetLabel: "管理者b（b@example.com）",
      },
    ]);
  });

  test("自分自身は停止できない", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b");

    expect(await suspendAdmin(db, { actor, targetId: "a" })).toEqual({
      ok: false,
      reason: "self",
    });
    expect(await countActiveAdmins(db)).toBe(2);
  });

  test("すでに停止している人・いない人は、理由を返す", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b", { banned: true });

    expect(await suspendAdmin(db, { actor, targetId: "b" })).toEqual({
      ok: false,
      reason: "already_suspended",
    });
    expect(await suspendAdmin(db, { actor, targetId: "missing" })).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await db.select().from(auditLogs)).toEqual([]);
  });

  test("停止された人は、ほかの人を停止できない", async () => {
    const actor = await insertAdmin("a", { banned: true });
    await insertAdmin("b");
    await insertAdmin("c");

    expect(await suspendAdmin(db, { actor, targetId: "b" })).toEqual({
      ok: false,
      reason: "actor_inactive",
    });
    expect(await countActiveAdmins(db)).toBe(2);
  });

  test("有効な管理者が2人のとき、互いを同時に停止しても、1人は残る", async () => {
    const a = await insertAdmin("a");
    const b = await insertAdmin("b");

    const results = await Promise.all([
      suspendAdmin(db, { actor: a, targetId: "b" }),
      suspendAdmin(db, { actor: b, targetId: "a" }),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([
      { ok: false, reason: "actor_inactive" },
    ]);
    expect(await countActiveAdmins(db)).toBe(1);
  });

  test("最後の1人の有効な管理者は、どの組み合わせでも停止されない", async () => {
    // a だけが有効。停止されている b が a を停止しようとしても、止まる。
    await insertAdmin("a");
    const b = await insertAdmin("b", { banned: true });

    const result = await suspendAdmin(db, { actor: b, targetId: "a" });

    expect(result.ok).toBe(false);
    expect(await countActiveAdmins(db)).toBe(1);
  });

  test("管理者でない行は停止の対象にしない", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("u", { role: "user" });

    expect(await suspendAdmin(db, { actor, targetId: "u" })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("resumeAdmin", () => {
  test("停止した人を再開し、記録を残す", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b", { banned: true });

    const result = await resumeAdmin(db, { actor, targetId: "b" });

    expect(result).toMatchObject({ ok: true, admin: { suspended: false } });
    expect(await countActiveAdmins(db)).toBe(2);
    expect(await db.select().from(auditLogs)).toMatchObject([
      { action: "admin_resumed", targetId: "b" },
    ]);
  });

  test("停止していない人は、再開しない", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b");

    expect(await resumeAdmin(db, { actor, targetId: "b" })).toEqual({
      ok: false,
      reason: "not_suspended",
    });
  });
});

describe("resetAdminTwoFactor", () => {
  async function enableTwoFactor(userId: string) {
    await db
      .update(userTable)
      .set({ twoFactorEnabled: true })
      .where(eq(userTable.id, userId));
    await db.insert(twoFactorTable).values({
      id: `tf-${userId}`,
      secret: "encrypted-secret",
      backupCodes: "encrypted-codes",
      userId,
      verified: true,
    });
  }

  test("ほかの人の2要素認証を外し、セッションを消し、記録を残す", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b");
    await enableTwoFactor("b");
    await insertSession("b");

    const result = await resetAdminTwoFactor(db, { actor, targetId: "b" });

    expect(result).toMatchObject({ ok: true });
    expect(await findTwoFactorStatus(db, "b")).toEqual({
      enabled: false,
      pendingSetup: false,
    });
    expect(
      await db
        .select()
        .from(twoFactorTable)
        .where(eq(twoFactorTable.userId, "b"))
    ).toEqual([]);
    expect(await sessionCount("b")).toBe(0);
    const logs = await db.select().from(auditLogs);
    expect(logs).toMatchObject([
      { action: "admin_two_factor_reset", targetId: "b" },
    ]);
    // 記録に秘密が入っていない。
    expect(JSON.stringify(logs)).not.toContain("encrypted");
  });

  test("自分の2要素認証は、ここでは外せない", async () => {
    const actor = await insertAdmin("a");
    await enableTwoFactor("a");

    expect(await resetAdminTwoFactor(db, { actor, targetId: "a" })).toEqual({
      ok: false,
      reason: "self",
    });
    expect((await findTwoFactorStatus(db, "a")).enabled).toBe(true);
  });

  test("有効にしていない人は、理由を返す", async () => {
    const actor = await insertAdmin("a");
    await insertAdmin("b");

    expect(await resetAdminTwoFactor(db, { actor, targetId: "b" })).toEqual({
      ok: false,
      reason: "not_enabled",
    });
  });
});

describe("仮のパスワードとパスワードの変更", () => {
  test("追加したときは、パスワードを変える印を付けて記録する", async () => {
    const actor = await insertAdmin("a");
    const added = await insertAdmin("b");
    await insertSession("b");

    await markTemporaryPassword(db, {
      actor,
      admin: added,
      action: "admin_created",
    });

    const admins = await findAdminUsers(db);
    expect(admins.find((admin) => admin.id === "b")?.mustChangePassword).toBe(
      true
    );
    // 追加のときは、セッションを消さない（まだない）。
    expect(await sessionCount("b")).toBe(1);
    expect(await db.select().from(auditLogs)).toMatchObject([
      { action: "admin_created", targetId: "b" },
    ]);
  });

  test("設定し直したときは、その人のセッションを消す", async () => {
    const actor = await insertAdmin("a");
    const target = await insertAdmin("b");
    await insertSession("b");

    await markTemporaryPassword(db, {
      actor,
      admin: target,
      action: "admin_password_reset",
    });

    expect(await sessionCount("b")).toBe(0);
  });
});

describe("findAdminUsers", () => {
  test("有効な人を先に、追加した順に返す", async () => {
    await insertAdmin("a");
    await insertAdmin("b", { banned: true });
    await insertAdmin("c");
    await insertAdmin("u", { role: "user" });

    const admins = await findAdminUsers(db);

    expect(admins.map((admin) => [admin.id, admin.suspended])).toEqual([
      ["a", false],
      ["c", false],
      ["b", true],
    ]);
  });
});
