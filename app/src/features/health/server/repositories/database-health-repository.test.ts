import { describe, expect, it } from "vitest";
import { createTestDb } from "#src/test-utils/create-test-db.ts";
import { pingDatabase } from "./database-health-repository.ts";

describe("pingDatabase", () => {
  it("DB に届けば、例外を投げない", async () => {
    const testDb = await createTestDb();
    try {
      await expect(pingDatabase(testDb.db)).resolves.toBeUndefined();
    } finally {
      await testDb.dispose();
    }
  });

  it("DB に届かなければ、例外を投げる", async () => {
    const testDb = await createTestDb();
    await testDb.dispose();
    await expect(pingDatabase(testDb.db)).rejects.toThrow();
  });
});
