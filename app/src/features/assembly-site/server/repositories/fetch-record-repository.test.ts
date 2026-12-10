import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createFetchRecord,
  findRecentFetchRecords,
} from "./fetch-record-repository.ts";

const PAGE = "https://www.pref.nagano.lg.jp/gikai/example/page.html";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
  await createFetchRecord(testDb.db, {
    url: `${PAGE}?1`,
    pageKind: "session_list",
    httpStatus: 200,
    outcome: "succeeded",
  });
  await createFetchRecord(testDb.db, {
    url: `${PAGE}?2`,
    pageKind: "bill_list",
    httpStatus: 200,
    outcome: "unreadable",
    errorKind: "table_not_found",
    errorMessage: "議案の表が見つからない",
  });
  await createFetchRecord(testDb.db, {
    url: `${PAGE}?3`,
    pageKind: "schedule",
    outcome: "fetch_failed",
    errorKind: "network",
    errorMessage: "timeout",
  });
});

afterAll(async () => {
  await testDb.dispose();
});

describe("findRecentFetchRecords", () => {
  it("新しい順に返す", async () => {
    const records = await findRecentFetchRecords(testDb.db);
    expect(records.map((record) => record.url)).toEqual([
      `${PAGE}?3`,
      `${PAGE}?2`,
      `${PAGE}?1`,
    ]);
  });

  it("problemsOnly なら、うまく読めなかったものだけを返す", async () => {
    const records = await findRecentFetchRecords(testDb.db, {
      problemsOnly: true,
    });
    expect(records.map((record) => record.outcome)).toEqual([
      "fetch_failed",
      "unreadable",
    ]);
  });

  it("件数の上限を守る", async () => {
    const records = await findRecentFetchRecords(testDb.db, { limit: 1 });
    expect(records).toHaveLength(1);
  });
});
