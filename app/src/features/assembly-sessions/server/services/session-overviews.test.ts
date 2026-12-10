import { billChangeCandidates } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { createAssemblySession } from "../repositories/assembly-session-repository.ts";
import { findSessionOverviews } from "./session-overviews.ts";

const PAGE = "https://www.pref.nagano.lg.jp/gikai/example.html";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.dispose();
});

describe("findSessionOverviews", () => {
  it("会期ごとに、議案の数と判断待ちの候補の数を数える", async () => {
    const november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: PAGE,
    });
    await createAssemblySession(testDb.db, {
      kind: "extraordinary",
      year: 2026,
      month: 1,
      sourceUrl: PAGE,
    });
    for (const number of [1, 2, 3]) {
      const bill = await createBill(testDb.db, {
        sessionId: november.id,
        numberSeries: "governor",
        number,
        title: `議案${number}`,
        submitter: "governor",
        sourceUrl: PAGE,
      });
      if (number === 1) {
        await updateBillPublishStatus(testDb.db, bill.id, "published");
        await testDb.db.insert(billChangeCandidates).values({
          billId: bill.id,
          changes: [{ field: "title", from: "議案1", to: "新しい件名" }],
          sourceUrl: PAGE,
        });
      }
    }

    expect(await findSessionOverviews(testDb.db)).toEqual([
      {
        id: november.id,
        name: "令和8年11月定例会",
        sessionNumber: null,
        period: "令和8年11月26日 〜 令和8年12月11日",
        bills: 3,
        drafts: 2,
        published: 1,
        pendingCandidates: 1,
      },
      expect.objectContaining({
        name: "令和8年1月臨時会",
        period: "日程はまだ分かりません",
        bills: 0,
        pendingCandidates: 0,
      }),
    ]);
  });
});
