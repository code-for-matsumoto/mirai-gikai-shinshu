import { assemblySiteImportRuns } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  findRecentImportRuns,
  recordImportRunFinished,
  recordImportRunStarted,
} from "../repositories/import-run-repository.ts";
import { reconcileImportRuns, startAssemblySiteImport } from "./import-runs.ts";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.dispose();
});

beforeEach(async () => {
  await testDb.db.delete(assemblySiteImportRuns);
});

const TERMS = [{ kind: "regular" as const, year: 2026, month: 11 }];

describe("import-run-repository", () => {
  it("始まりを記録し、同じインスタンスの2回目の記録は無視する", async () => {
    await recordImportRunStarted(testDb.db, {
      workflowInstanceId: "a",
      trigger: "admin",
      terms: TERMS,
    });
    await recordImportRunStarted(testDb.db, {
      workflowInstanceId: "a",
      trigger: "cron",
      terms: null,
    });
    const runs = await findRecentImportRuns(testDb.db);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      workflowInstanceId: "a",
      trigger: "admin",
      terms: TERMS,
      status: "running",
      finishedAt: null,
    });
  });

  it("終わりを記録する。終わった記録は書き換えない", async () => {
    await recordImportRunStarted(testDb.db, {
      workflowInstanceId: "b",
      trigger: "cron",
      terms: null,
    });
    await recordImportRunFinished(testDb.db, "b", {
      status: "succeeded",
      result: { pages: 6 },
    });
    await recordImportRunFinished(testDb.db, "b", {
      status: "failed",
      errorMessage: "あとから",
    });
    const [run] = await findRecentImportRuns(testDb.db);
    expect(run).toMatchObject({
      status: "succeeded",
      result: { pages: 6 },
      errorMessage: null,
    });
    expect(run.finishedAt).not.toBeNull();
  });
});

describe("startAssemblySiteImport", () => {
  it("Workflow を起動し、実行中として記録する", async () => {
    const created: unknown[] = [];
    const result = await startAssemblySiteImport(
      testDb.db,
      { terms: TERMS },
      {
        create: async (input) => {
          created.push(input);
        },
        newId: () => "run-1",
      }
    );
    expect(result).toEqual({ ok: true, workflowInstanceId: "run-1" });
    expect(created).toEqual([{ id: "run-1", target: "bills", terms: TERMS }]);
    const [run] = await findRecentImportRuns(testDb.db);
    expect(run).toMatchObject({
      trigger: "admin",
      target: "bills",
      status: "running",
    });
  });

  it("名簿の取り込みを起動する。会期の指定は渡さない", async () => {
    const created: unknown[] = [];
    await startAssemblySiteImport(
      testDb.db,
      { target: "roster", terms: TERMS },
      {
        create: async (input) => {
          created.push(input);
        },
        newId: () => "run-roster",
      }
    );
    expect(created).toEqual([
      { id: "run-roster", target: "roster", terms: undefined },
    ]);
    const [run] = await findRecentImportRuns(testDb.db);
    expect(run).toMatchObject({ target: "roster", terms: null });
  });

  it("名簿の取り込みが実行中なら、会期と議案の取り込みも起動しない", async () => {
    await recordImportRunStarted(testDb.db, {
      workflowInstanceId: "roster-1",
      trigger: "cron",
      target: "roster",
      terms: null,
    });
    const result = await startAssemblySiteImport(
      testDb.db,
      {},
      { create: async () => {} }
    );
    expect(result).toMatchObject({
      ok: false,
      running: { workflowInstanceId: "roster-1", target: "roster" },
    });
  });

  it("実行中のものがあれば起動しない（定期実行が動いているときも）", async () => {
    await recordImportRunStarted(testDb.db, {
      workflowInstanceId: "cron-1",
      trigger: "cron",
      terms: null,
    });
    let called = false;
    const result = await startAssemblySiteImport(
      testDb.db,
      {},
      {
        create: async () => {
          called = true;
        },
      }
    );
    expect(result).toMatchObject({
      ok: false,
      reason: "running",
      running: { workflowInstanceId: "cron-1" },
    });
    expect(called).toBe(false);
  });

  it("30分より前に始まって終わっていない記録は、起動を止めない", async () => {
    await testDb.db.insert(assemblySiteImportRuns).values({
      workflowInstanceId: "old",
      trigger: "cron",
      startedAt: "2026-12-10T03:00:00Z",
    });
    const result = await startAssemblySiteImport(
      testDb.db,
      {},
      {
        create: async () => {},
        now: new Date("2026-12-10T05:00:00Z"),
        newId: () => "new",
      }
    );
    expect(result).toEqual({ ok: true, workflowInstanceId: "new" });
  });
});

describe("reconcileImportRuns", () => {
  it("Workflow の状態を確かめ、終わっていれば記録を直す", async () => {
    for (const id of ["done", "broken", "still"]) {
      await recordImportRunStarted(testDb.db, {
        workflowInstanceId: id,
        trigger: "cron",
        terms: null,
      });
    }
    await reconcileImportRuns(testDb.db, async (id) => {
      if (id === "done") return { status: "complete", output: { pages: 3 } };
      if (id === "broken") throw new Error("見つからない");
      return { status: "running" };
    });
    const runs = await testDb.db.select().from(assemblySiteImportRuns);
    const byId = new Map(runs.map((run) => [run.workflowInstanceId, run]));
    expect(byId.get("done")).toMatchObject({
      status: "succeeded",
      result: { pages: 3 },
    });
    // 見つからなくても、始まったばかりなら実行中のまま。
    expect(byId.get("broken")?.status).toBe("running");
    expect(byId.get("still")?.status).toBe("running");

    await testDb.db
      .update(assemblySiteImportRuns)
      .set({ startedAt: "2026-12-10T03:00:00Z" })
      .where(eq(assemblySiteImportRuns.workflowInstanceId, "broken"));
    await reconcileImportRuns(
      testDb.db,
      async () => null,
      new Date("2026-12-10T05:00:00Z")
    );
    const [broken] = await testDb.db
      .select()
      .from(assemblySiteImportRuns)
      .where(eq(assemblySiteImportRuns.workflowInstanceId, "broken"));
    expect(broken.status).toBe("failed");
  });
});
