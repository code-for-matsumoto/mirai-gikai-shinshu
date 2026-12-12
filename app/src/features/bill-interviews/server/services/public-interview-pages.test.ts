import { billInterviews, interviewSettings } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedChatBills } from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createInterview,
  saveInterviewSettings,
  setInterviewIntakeAccepting,
  setInterviewStatus,
} from "../repositories/interview-repository.ts";
import {
  loadInterviewEntrance,
  loadInterviewPage,
} from "./public-interview-pages.ts";

const SESSION = "2026-11-regular";
const GOAL = "見本の手数料の負担について聞きたい";

describe("public-interview-pages", () => {
  let testDb: TestDb;
  let billId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ withExplanationId: billId } = await seedChatBills(testDb.db));
  });

  beforeEach(async () => {
    await testDb.db.delete(billInterviews);
    await testDb.db.delete(interviewSettings);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function openInterview() {
    const id = (await createInterview(testDb.db, billId)) as number;
    await saveInterviewSettings(
      testDb.db,
      id,
      { goal: GOAL, pillars: ["柱1", "柱2", "柱3"] },
      "管理者"
    );
    await setInterviewStatus(testDb.db, id, "open", "管理者", new Date());
    return id;
  }

  it("開いていて、サイト全体で受け付けているときだけ、入口を出し、聞きたいことを出す", async () => {
    expect(await loadInterviewEntrance(testDb.db, SESSION, "governor-1")).toBe(
      false
    );
    expect(await loadInterviewPage(testDb.db, SESSION, "governor-1")).toEqual({
      session: { name: "令和8年11月定例会", slug: SESSION },
      bill: expect.objectContaining({
        numberLabel: "第1号",
        slug: "governor-1",
      }),
      open: false,
      goal: null,
      reportPublished: false,
    });
    await openInterview();
    expect(await loadInterviewEntrance(testDb.db, SESSION, "governor-1")).toBe(
      true
    );
    expect(
      await loadInterviewPage(testDb.db, SESSION, "governor-1")
    ).toMatchObject({ open: true, goal: GOAL });

    await setInterviewIntakeAccepting(testDb.db, false, "管理者");
    expect(await loadInterviewEntrance(testDb.db, SESSION, "governor-1")).toBe(
      false
    );
    expect(
      await loadInterviewPage(testDb.db, SESSION, "governor-1")
    ).toMatchObject({ open: false, goal: null });
  });

  it("公開していない議案・解説のない議案・形の違う URL は、ページを出さない（404）", async () => {
    for (const billSlug of ["governor-2", "governor-3", "governor-4", "x-1"]) {
      expect(await loadInterviewPage(testDb.db, SESSION, billSlug)).toBeNull();
      expect(await loadInterviewEntrance(testDb.db, SESSION, billSlug)).toBe(
        false
      );
    }
    expect(await loadInterviewPage(testDb.db, "nope", "governor-1")).toBeNull();
  });
});
