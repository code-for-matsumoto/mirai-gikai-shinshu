import { rateLimitTable } from "@auth-schema";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { RATE_LIMIT_RETENTION_MS } from "../../shared/utils/auth-settings.ts";
import { deleteOldRateLimits } from "./rate-limit-repository.ts";

const testDb: TestDb = await createTestDb();
const { db } = testDb;

afterAll(async () => {
  await testDb.dispose();
});

const NOW = new Date("2026-12-11T00:00:00Z");

async function insertRow(id: string, lastRequest: number) {
  await db.insert(rateLimitTable).values({
    id,
    key: `203.0.113.${id}|/sign-in/email`,
    count: 1,
    lastRequest,
  });
}

async function remainingIds(): Promise<string[]> {
  const rows = await db.select({ id: rateLimitTable.id }).from(rateLimitTable);
  return rows.map((row) => row.id).sort();
}

beforeEach(async () => {
  await db.delete(rateLimitTable);
});

describe("deleteOldRateLimits", () => {
  test("残す時間より前に使われた行だけを消す", async () => {
    const boundary = NOW.getTime() - RATE_LIMIT_RETENTION_MS;
    await insertRow("1", boundary - 1);
    await insertRow("2", boundary);
    await insertRow("3", NOW.getTime() - 30_000);

    expect(await deleteOldRateLimits(db, NOW)).toBe(1);
    expect(await remainingIds()).toEqual(["2", "3"]);
  });

  test("1回に消すのは上限の数まで。古いものから消す", async () => {
    const old = NOW.getTime() - RATE_LIMIT_RETENTION_MS - 60_000;
    await insertRow("1", old - 3);
    await insertRow("2", old - 2);
    await insertRow("3", old - 1);

    expect(await deleteOldRateLimits(db, NOW, 2)).toBe(2);
    expect(await remainingIds()).toEqual(["3"]);
  });
});
