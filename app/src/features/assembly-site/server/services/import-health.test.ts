import { assemblySiteImportRuns, fetchRecords } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { findFetchRecordOutcomesSince } from "../repositories/fetch-record-repository.ts";
import { findLatestSucceededImportRun } from "../repositories/import-run-repository.ts";
import { loadImportHealth } from "./import-health.ts";

const NOW = new Date("2026-12-10T09:00:00Z");
const PAGE = "https://www.pref.nagano.lg.jp/gikai/a.html";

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

function run(
  id: string,
  status: "running" | "succeeded" | "failed",
  startedAt: string,
  target: "bills" | "roster" = "bills"
) {
  return {
    workflowInstanceId: id,
    trigger: "cron" as const,
    target,
    status,
    startedAt,
    finishedAt: status === "running" ? null : startedAt.replace(":00Z", ":30Z"),
    errorMessage: status === "failed" ? "途中で失敗した" : null,
  };
}

function record(outcome: "succeeded" | "unreadable", fetchedAt: string) {
  return {
    url: PAGE,
    pageKind: "bill_list" as const,
    fetchedAt,
    outcome,
    errorKind: outcome === "succeeded" ? null : "table_not_found",
    errorMessage: outcome === "succeeded" ? null : "議案の表が見つからない",
  };
}

describe("findLatestSucceededImportRun", () => {
  it("完了した実行のうち、いちばん新しいものを返す", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values([
        run("a", "succeeded", "2026-12-09T08:00:00Z"),
        run("b", "succeeded", "2026-12-09T22:00:00Z"),
        run("c", "failed", "2026-12-10T08:00:00Z"),
      ]);
    expect(
      (await findLatestSucceededImportRun(testDb.db, "bills"))
        ?.workflowInstanceId
    ).toBe("b");
  });

  it("完了した実行がなければ null", async () => {
    expect(await findLatestSucceededImportRun(testDb.db, "bills")).toBeNull();
  });

  it("名簿の実行は、議案の取り込みの完了に数えない", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values([
        run("a", "succeeded", "2026-12-08T08:00:00Z"),
        run("r", "succeeded", "2026-12-10T03:10:00Z", "roster"),
      ]);
    expect(
      (await findLatestSucceededImportRun(testDb.db, "bills"))
        ?.workflowInstanceId
    ).toBe("a");
    expect(
      (await findLatestSucceededImportRun(testDb.db, "roster"))
        ?.workflowInstanceId
    ).toBe("r");
  });
});

describe("loadImportHealth（議案と名簿を分けて見る）", () => {
  it("名簿の実行が完了していても、議案の取り込みが長く完了していなければ知らせる", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values([
        run("a", "succeeded", "2026-12-08T08:00:00Z"),
        run("r", "succeeded", "2026-12-10T03:10:00Z", "roster"),
      ]);
    const health = await loadImportHealth(testDb.db, NOW);
    expect(health.issues.map((issue) => issue.kind)).toEqual([
      "no_recent_success",
    ]);
  });

  it("名簿の取り込みの失敗は、議案の失敗とは別に知らせる", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values([
        run("a", "succeeded", "2026-12-10T08:00:00Z"),
        run("r", "failed", "2026-12-10T03:10:00Z", "roster"),
      ]);
    const health = await loadImportHealth(testDb.db, NOW);
    expect(health.issues).toMatchObject([
      { kind: "latest_roster_run_failed", level: "warning" },
    ]);
  });
});

describe("findFetchRecordOutcomesSince", () => {
  it("指定した時刻以降の記録を、失敗の内容を含めずに新しい順で返す", async () => {
    await testDb.db
      .insert(fetchRecords)
      .values([
        record("unreadable", "2026-12-01T00:00:00Z"),
        record("succeeded", "2026-12-09T00:00:00Z"),
        record("unreadable", "2026-12-10T00:00:00Z"),
      ]);
    const rows = await findFetchRecordOutcomesSince(
      testDb.db,
      "2026-12-03T09:00:00Z"
    );
    expect(rows.map((row) => [row.outcome, row.fetchedAt])).toEqual([
      ["unreadable", "2026-12-10T00:00:00Z"],
      ["succeeded", "2026-12-09T00:00:00Z"],
    ]);
    expect(Object.keys(rows[0]).sort()).toEqual([
      "fetchedAt",
      "id",
      "outcome",
      "pageKind",
      "url",
    ]);
  });
});

describe("loadImportHealth", () => {
  it("問題がなければ、知らせは空", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values(run("a", "succeeded", "2026-12-10T08:00:00Z"));
    await testDb.db
      .insert(fetchRecords)
      .values(record("succeeded", "2026-12-10T08:00:10Z"));

    const health = await loadImportHealth(testDb.db, NOW);
    expect(health.issues).toEqual([]);
    expect(health.lastSucceededAt).toBe("2026-12-10T08:00:30Z");
    expect(health.checkedFetches).toBe(1);
  });

  it("DB の記録から、失敗・止まった実行・続けて読めないページを知らせる", async () => {
    await testDb.db
      .insert(assemblySiteImportRuns)
      .values([
        run("a", "succeeded", "2026-12-08T08:00:00Z"),
        run("b", "running", "2026-12-09T22:00:00Z"),
        run("c", "failed", "2026-12-10T08:00:00Z"),
      ]);
    await testDb.db
      .insert(fetchRecords)
      .values([
        record("unreadable", "2026-12-09T22:00:10Z"),
        record("unreadable", "2026-12-10T08:00:10Z"),
      ]);

    const health = await loadImportHealth(testDb.db, NOW);
    expect(health.issues.map((issue) => issue.kind)).toEqual([
      "latest_run_failed",
      "no_recent_success",
      "repeated_fetch_failures",
      "stalled_run",
    ]);
  });
});
