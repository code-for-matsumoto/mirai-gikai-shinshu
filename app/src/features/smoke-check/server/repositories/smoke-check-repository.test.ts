import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createSmokeCheck,
  findRecentSmokeChecks,
} from "./smoke-check-repository.ts";

describe("smoke-check-repository", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("記録がなければ空の配列を返す", async () => {
    expect(await findRecentSmokeChecks(testDb.db)).toEqual([]);
  });

  it("作成した記録を、新しい順に返す", async () => {
    await createSmokeCheck(testDb.db, { source: "admin", note: "1件目" });
    await createSmokeCheck(testDb.db, { source: "workflow", note: "2件目" });

    const checks = await findRecentSmokeChecks(testDb.db);

    expect(checks.map((check) => check.note)).toEqual(["2件目", "1件目"]);
    expect(checks[0].source).toBe("workflow");
  });

  it("作成日時を UTC の ISO 8601 形式で入れる", async () => {
    const [latest] = await findRecentSmokeChecks(testDb.db);

    expect(latest.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  });

  it("返すのは最新の20件まで", async () => {
    for (let index = 0; index < 25; index++) {
      await createSmokeCheck(testDb.db, {
        source: "admin",
        note: `連番 ${index}`,
      });
    }

    const checks = await findRecentSmokeChecks(testDb.db);

    expect(checks).toHaveLength(20);
    expect(checks[0].note).toBe("連番 24");
  });
});
