import { auditLogs } from "@schema";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  type AuditLogEntry,
  buildAuditLogInsert,
  countAuditLogs,
  findAuditLogs,
  recordAuditLog,
  recordAuditLogs,
} from "./audit-log-repository.ts";

const testDb: TestDb = await createTestDb();
const { db } = testDb;

afterAll(async () => {
  await testDb.dispose();
});

beforeEach(async () => {
  await db.delete(auditLogs);
});

const actor = { id: "admin-1", name: "管理者1" };

function billEntry(id: number): AuditLogEntry {
  return {
    actor,
    action: "bill_published",
    target: { type: "bill", id, label: `議案${id}` },
  };
}

describe("recordAuditLog", () => {
  test("だれが・何を・何に対してを記録し、時刻は DB が入れる", async () => {
    await recordAuditLog(db, billEntry(7));

    const [log] = await findAuditLogs(db, { limit: 10 });
    expect(log).toMatchObject({
      actorUserId: "admin-1",
      actorName: "管理者1",
      action: "bill_published",
      targetType: "bill",
      targetId: "7",
      targetLabel: "議案7",
    });
    expect(log.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });

  test("手元のコマンドからの操作は、操作した人の id が空", async () => {
    await recordAuditLog(db, {
      actor: { id: null, name: "手元のコマンド" },
      action: "admin_created",
      target: { type: "admin", id: "u1", label: "管理者" },
    });

    const [log] = await findAuditLogs(db, { limit: 10 });
    expect(log.actorUserId).toBeNull();
  });

  test("決めた値のほかの操作は、DB が受け付けない", async () => {
    await expect(
      recordAuditLog(db, {
        ...billEntry(1),
        action: "unknown_action" as AuditLogEntry["action"],
      })
    ).rejects.toThrow();
  });
});

describe("recordAuditLogs", () => {
  test("たくさんの件数も、文を分けて記録する", async () => {
    await recordAuditLogs(
      db,
      Array.from({ length: 40 }, (_, index) => billEntry(index + 1))
    );

    expect(await countAuditLogs(db)).toBe(40);
  });

  test("0件なら何もしない", async () => {
    await recordAuditLogs(db, []);
    expect(await countAuditLogs(db)).toBe(0);
  });
});

describe("buildAuditLogInsert", () => {
  test("ほかの書き込みと同じ batch に入れられる", async () => {
    await db.batch([
      buildAuditLogInsert(db, billEntry(1)),
      buildAuditLogInsert(db, billEntry(2)),
    ]);
    expect(await countAuditLogs(db)).toBe(2);
  });
});

describe("findAuditLogs と countAuditLogs", () => {
  test("新しい順に返し、対象の種類で絞れる", async () => {
    await recordAuditLog(db, billEntry(1));
    await recordAuditLog(db, {
      actor,
      action: "admin_suspended",
      target: { type: "admin", id: "u2", label: "管理者2" },
    });
    await recordAuditLog(db, billEntry(3));

    const all = await findAuditLogs(db, { limit: 10 });
    expect(all.map((log) => log.targetId)).toEqual(["3", "u2", "1"]);

    const bills = await findAuditLogs(db, { limit: 10, targetType: "bill" });
    expect(bills.map((log) => log.targetId)).toEqual(["3", "1"]);
    expect(await countAuditLogs(db, { targetType: "admin" })).toBe(1);

    const secondPage = await findAuditLogs(db, { limit: 2, offset: 2 });
    expect(secondPage.map((log) => log.targetId)).toEqual(["1"]);
  });
});
