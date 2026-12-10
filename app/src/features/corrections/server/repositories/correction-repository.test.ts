import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createBill } from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  addCorrection,
  findCorrections,
  findCorrectionsByBillId,
} from "./correction-repository.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";

describe("correction-repository", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("足した記録を、直した日の新しい順に返す。議案ごとにも引ける", async () => {
    const session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: SOURCE,
    });
    const bill = await createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number: 1,
      title: "テスト用の議案",
      submitter: "governor",
      sourceUrl: SOURCE,
    });
    const record = (correctedOn: string, billId: number | null) => ({
      correctedOn,
      billId,
      pagePath: "/sessions/2026-11-regular/bills/governor-1",
      pageTitle: "テスト用の議案",
      summary: `${correctedOn}に直した。`,
      reason: "資料で確かめたため。",
    });
    await addCorrection(testDb.db, record("2026-12-01", bill.id));
    await addCorrection(testDb.db, record("2026-12-05", null));
    await addCorrection(testDb.db, record("2026-12-03", bill.id));

    expect(
      (await findCorrections(testDb.db)).map((correction) => correction.date)
    ).toEqual(["2026-12-05", "2026-12-03", "2026-12-01"]);
    expect(await findCorrectionsByBillId(testDb.db, bill.id)).toEqual([
      {
        date: "2026-12-03",
        pagePath: "/sessions/2026-11-regular/bills/governor-1",
        pageTitle: "テスト用の議案",
        summary: "2026-12-03に直した。",
        reason: "資料で確かめたため。",
      },
      expect.objectContaining({ date: "2026-12-01" }),
    ]);
  });

  it("日付の形でない日と、/ で始まらないパスは DB が受け付けない", async () => {
    const base = {
      correctedOn: "2026-12-01",
      billId: null,
      pagePath: "/corrections",
      pageTitle: "ページ",
      summary: "直した。",
      reason: "理由。",
    };
    await expect(
      addCorrection(testDb.db, { ...base, correctedOn: "2026-02-30" })
    ).rejects.toThrow();
    await expect(
      addCorrection(testDb.db, { ...base, pagePath: "https://example.com/" })
    ).rejects.toThrow();
  });
});
