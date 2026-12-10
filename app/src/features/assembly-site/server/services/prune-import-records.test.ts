import { assemblySiteImportRuns, fetchRecords } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  deleteOldFetchRecords,
  findLatestSucceededFetchRecord,
} from "../repositories/fetch-record-repository.ts";
import { deleteOldImportRuns } from "../repositories/import-run-repository.ts";
import { pruneImportRecords } from "./prune-import-records.ts";

const PAGE_A = "https://www.pref.nagano.lg.jp/gikai/a.html";
const PAGE_B = "https://www.pref.nagano.lg.jp/gikai/b.html";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.dispose();
});

beforeEach(async () => {
  await testDb.db.delete(fetchRecords);
  await testDb.db.delete(assemblySiteImportRuns);
});

function succeeded(url: string, fetchedAt: string, contentHash: string) {
  return {
    url,
    pageKind: "bill_list" as const,
    fetchedAt,
    httpStatus: 200,
    contentHash,
    outcome: "succeeded" as const,
  };
}

function unreadable(url: string, fetchedAt: string) {
  return {
    url,
    pageKind: "bill_list" as const,
    fetchedAt,
    httpStatus: 200,
    outcome: "unreadable" as const,
    errorKind: "table_not_found",
    errorMessage: "議案の表が見つからない",
  };
}

async function remainingFetchedAt(): Promise<string[]> {
  const rows = await testDb.db
    .select({ url: fetchRecords.url, fetchedAt: fetchRecords.fetchedAt })
    .from(fetchRecords)
    .orderBy(fetchRecords.url, fetchRecords.fetchedAt);
  return rows.map((row) => `${row.url.slice(-6)} ${row.fetchedAt}`);
}

describe("deleteOldFetchRecords", () => {
  it("古い記録を消し、URL ごとの最新の成功の記録は古くても残す", async () => {
    await testDb.db.insert(fetchRecords).values([
      succeeded(PAGE_A, "2026-01-01T00:00:00Z", "a1"),
      succeeded(PAGE_A, "2026-02-01T00:00:00Z", "a2"),
      unreadable(PAGE_A, "2026-03-01T00:00:00Z"),
      succeeded(PAGE_A, "2026-12-01T00:00:00Z", "a3"),
      // PAGE_B は、最新の成功が消す期間の中にある。
      succeeded(PAGE_B, "2026-01-01T00:00:00Z", "b1"),
      succeeded(PAGE_B, "2026-02-01T00:00:00Z", "b2"),
      unreadable(PAGE_B, "2026-12-01T00:00:00Z"),
    ]);

    const deleted = await deleteOldFetchRecords(testDb.db, {
      before: "2026-06-01T00:00:00Z",
      limit: 100,
    });

    expect(deleted).toBe(4);
    expect(await remainingFetchedAt()).toEqual([
      "a.html 2026-12-01T00:00:00Z",
      "b.html 2026-02-01T00:00:00Z",
      "b.html 2026-12-01T00:00:00Z",
    ]);
    // 内容が変わったかの判断と「最終確認日」に使う記録は、変わらない。
    expect(
      (await findLatestSucceededFetchRecord(testDb.db, PAGE_B))?.contentHash
    ).toBe("b2");
  });

  it("1回に消すのは limit 件まで。古いものから消す", async () => {
    await testDb.db
      .insert(fetchRecords)
      .values([
        unreadable(PAGE_A, "2026-01-01T00:00:00Z"),
        unreadable(PAGE_A, "2026-01-02T00:00:00Z"),
        unreadable(PAGE_A, "2026-01-03T00:00:00Z"),
      ]);

    expect(
      await deleteOldFetchRecords(testDb.db, {
        before: "2026-06-01T00:00:00Z",
        limit: 2,
      })
    ).toBe(2);
    expect(await remainingFetchedAt()).toEqual(["a.html 2026-01-03T00:00:00Z"]);
  });
});

describe("deleteOldImportRuns", () => {
  it("古い終わった記録を消し、実行中の記録は古くても残す", async () => {
    await testDb.db.insert(assemblySiteImportRuns).values([
      {
        workflowInstanceId: "old-succeeded",
        trigger: "cron",
        status: "succeeded",
        startedAt: "2025-01-01T00:00:00Z",
        finishedAt: "2025-01-01T00:02:00Z",
      },
      {
        workflowInstanceId: "old-failed",
        trigger: "cron",
        status: "failed",
        startedAt: "2025-01-02T00:00:00Z",
        finishedAt: "2025-01-02T00:02:00Z",
        errorMessage: "途中で失敗した",
      },
      {
        workflowInstanceId: "old-running",
        trigger: "admin",
        status: "running",
        startedAt: "2025-01-03T00:00:00Z",
      },
      {
        workflowInstanceId: "new",
        trigger: "cron",
        status: "succeeded",
        startedAt: "2026-12-01T00:00:00Z",
        finishedAt: "2026-12-01T00:02:00Z",
      },
    ]);

    expect(
      await deleteOldImportRuns(testDb.db, {
        before: "2026-01-01T00:00:00Z",
        limit: 1,
      })
    ).toBe(1);
    expect(
      await deleteOldImportRuns(testDb.db, {
        before: "2026-01-01T00:00:00Z",
        limit: 100,
      })
    ).toBe(1);

    const rows = await testDb.db
      .select({ id: assemblySiteImportRuns.workflowInstanceId })
      .from(assemblySiteImportRuns)
      .orderBy(assemblySiteImportRuns.startedAt);
    expect(rows.map((row) => row.id)).toEqual(["old-running", "new"]);
  });
});

describe("pruneImportRecords", () => {
  it("取得記録は180日、実行の記録は365日より古いものを消す", async () => {
    const now = new Date("2026-12-10T00:00:00Z");
    await testDb.db
      .insert(fetchRecords)
      .values([
        unreadable(PAGE_A, "2026-06-12T23:59:59Z"),
        unreadable(PAGE_A, "2026-06-13T00:00:00Z"),
      ]);
    await testDb.db.insert(assemblySiteImportRuns).values([
      {
        workflowInstanceId: "a",
        trigger: "cron",
        status: "succeeded",
        startedAt: "2025-12-09T23:59:59Z",
        finishedAt: "2025-12-10T00:02:00Z",
      },
      {
        workflowInstanceId: "b",
        trigger: "cron",
        status: "succeeded",
        startedAt: "2025-12-10T00:00:00Z",
        finishedAt: "2025-12-10T00:02:00Z",
      },
    ]);

    expect(await pruneImportRecords(testDb.db, now)).toEqual({
      fetchRecords: 1,
      importRuns: 1,
    });
  });
});
