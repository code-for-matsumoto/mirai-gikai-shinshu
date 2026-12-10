import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  countErrorReports,
  countReportsSince,
  deleteResolvedErrorReports,
  findErrorReportById,
  findErrorReportsForAdmin,
  hasSameReportSince,
  insertErrorReport,
  reopenErrorReport,
  resolveErrorReport,
  updateErrorReportNote,
} from "./error-report-repository.ts";

const PAGE = "/sessions/2026-11-regular/bills/governor-1";
const ADMIN = { id: "admin-1", name: "管理者1" };

describe("error-report-repository", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("保存した報告は未対応で、対応済みにする・戻す・メモを書くができる", async () => {
    const { db } = testDb;
    const id = await insertErrorReport(db, {
      pagePath: PAGE,
      body: "金額が違います。",
    });
    const created = await findErrorReportById(db, id);
    expect(created).toMatchObject({
      pagePath: PAGE,
      body: "金額が違います。",
      status: "open",
      resolvedAt: null,
      resolvedByName: null,
      adminNote: null,
    });
    expect(created?.createdAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
    );

    const now = new Date("2026-12-11T03:00:00Z");
    expect(await resolveErrorReport(db, id, ADMIN, now)).toBe(true);
    // 2度目は、状態が変わらないので false（記録を二重に残さないため）。
    expect(await resolveErrorReport(db, id, ADMIN, now)).toBe(false);
    expect(await findErrorReportById(db, id)).toMatchObject({
      status: "resolved",
      resolvedAt: "2026-12-11T03:00:00Z",
      resolvedByUserId: "admin-1",
      resolvedByName: "管理者1",
    });

    expect(await updateErrorReportNote(db, id, "資料で確かめた")).toBe(true);
    expect(await reopenErrorReport(db, id)).toBe(true);
    expect(await reopenErrorReport(db, id)).toBe(false);
    expect(await findErrorReportById(db, id)).toMatchObject({
      status: "open",
      resolvedAt: null,
      resolvedByUserId: null,
      resolvedByName: null,
      adminNote: "資料で確かめた",
    });
    expect(await updateErrorReportNote(db, id, null)).toBe(true);
    expect((await findErrorReportById(db, id))?.adminNote).toBeNull();
    expect(await updateErrorReportNote(db, 999_999, "x")).toBe(false);
    expect(await findErrorReportById(db, 999_999)).toBeNull();
  });

  it("CHECK 制約: サイトの外のパス・空の本文・長すぎる本文は入らない", async () => {
    const { db } = testDb;
    await expect(
      insertErrorReport(db, { pagePath: "//evil.example/x", body: "本文" })
    ).rejects.toThrow();
    await expect(
      insertErrorReport(db, { pagePath: "https://evil.example", body: "本文" })
    ).rejects.toThrow();
    await expect(
      insertErrorReport(db, { pagePath: PAGE, body: "   " })
    ).rejects.toThrow();
    await expect(
      insertErrorReport(db, { pagePath: PAGE, body: "あ".repeat(2001) })
    ).rejects.toThrow();
  });

  it("件数・同じ本文の有無を、時刻で区切って数える", async () => {
    const { db } = testDb;
    const before = new Date(Date.now() - 60_000);
    await insertErrorReport(db, { pagePath: PAGE, body: "同じ本文" });
    await insertErrorReport(db, { pagePath: PAGE, body: "別の本文" });
    expect(await countReportsSince(db, before)).toBeGreaterThanOrEqual(2);
    expect(await countReportsSince(db, new Date(Date.now() + 60_000))).toBe(0);
    expect(
      await hasSameReportSince(db, {
        pagePath: PAGE,
        body: "同じ本文",
        since: before,
      })
    ).toBe(true);
    expect(
      await hasSameReportSince(db, {
        pagePath: "/sessions/2026-11-regular/bills/governor-2",
        body: "同じ本文",
        since: before,
      })
    ).toBe(false);
    expect(
      await hasSameReportSince(db, {
        pagePath: PAGE,
        body: "同じ本文",
        since: new Date(Date.now() + 60_000),
      })
    ).toBe(false);
  });

  it("一覧は新しい順で、状態で絞れる", async () => {
    const { db } = testDb;
    const all = await findErrorReportsForAdmin(db, { limit: 100 });
    expect(all.length).toBe(await countErrorReports(db));
    const ids = all.map((report) => report.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));

    const open = await findErrorReportsForAdmin(db, {
      status: "open",
      limit: 100,
    });
    expect(open.every((report) => report.status === "open")).toBe(true);
    expect(open.length).toBe(await countErrorReports(db, { status: "open" }));
  });

  it("対応済みにしてから日数がたったものだけを消す。未対応は消さない", async () => {
    const { db } = testDb;
    const old = await insertErrorReport(db, {
      pagePath: PAGE,
      body: "古い対応済み",
    });
    const recent = await insertErrorReport(db, {
      pagePath: PAGE,
      body: "新しい対応済み",
    });
    const open = await insertErrorReport(db, {
      pagePath: PAGE,
      body: "未対応のまま",
    });
    await resolveErrorReport(db, old, ADMIN, new Date("2026-08-01T00:00:00Z"));
    await resolveErrorReport(
      db,
      recent,
      ADMIN,
      new Date("2026-12-01T00:00:00Z")
    );
    const deleted = await deleteResolvedErrorReports(db, {
      resolvedBefore: new Date("2026-09-12T00:00:00Z"),
      limit: 1000,
    });
    expect(deleted).toBe(1);
    expect(await findErrorReportById(db, old)).toBeNull();
    expect(await findErrorReportById(db, recent)).not.toBeNull();
    expect(await findErrorReportById(db, open)).not.toBeNull();
  });
});
