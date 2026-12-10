import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  type Bill,
  createBill,
  findBillsForAdmin,
  findFeaturedBillsForAdmin,
  findFeaturedPublishedBills,
  setBillFeatured,
  updateBillPublishStatus,
} from "./bill-repository.ts";

// 注目の議案。公開ページ用の読み出しは、公開している議案だけを返す。

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";

describe("bill-repository（注目の議案）", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let first: Bill;
  let second: Bill;
  let draft: Bill;
  let plain: Bill;

  async function addBill(number: number, publish: boolean): Promise<Bill> {
    const bill = await createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number,
      title: `第${number}号の議案`,
      kind: "case",
      submitter: "governor",
      sourceUrl: SOURCE,
    });
    if (publish) {
      await updateBillPublishStatus(testDb.db, bill.id, "published");
    }
    return bill;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: SOURCE,
    });
    first = await addBill(1, true);
    second = await addBill(2, true);
    draft = await addBill(3, false);
    plain = await addBill(4, true);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("指定・解除は、状態が変わったときだけ true を返す", async () => {
    expect(await setBillFeatured(testDb.db, first.id, true)).toBe(true);
    expect(await setBillFeatured(testDb.db, first.id, true)).toBe(false);
    expect(await setBillFeatured(testDb.db, plain.id, false)).toBe(false);
    expect(await setBillFeatured(testDb.db, 99_999, true)).toBe(false);
  });

  it("公開ページ用は、公開している注目の議案だけを返す（下書きのまま指定したものは出さない）", async () => {
    await setBillFeatured(testDb.db, second.id, true);
    await setBillFeatured(testDb.db, draft.id, true);

    const published = await findFeaturedPublishedBills(testDb.db, 10);
    expect(published.map((row) => row.bill.id).sort()).toEqual(
      [first.id, second.id].sort()
    );
    expect(await findFeaturedPublishedBills(testDb.db, 1)).toHaveLength(1);

    // 管理画面用は、下書きも返す。
    const forAdmin = await findFeaturedBillsForAdmin(testDb.db);
    expect(forAdmin.map((row) => row.bill.id).sort()).toEqual(
      [first.id, second.id, draft.id].sort()
    );
    // 管理画面の議案の一覧で、注目の議案だけに絞れる。
    expect(
      (await findBillsForAdmin(testDb.db, { featured: true }))
        .map((bill) => bill.id)
        .sort()
    ).toEqual([first.id, second.id, draft.id].sort());
  });

  it("解除すると、公開ページに出なくなる", async () => {
    expect(await setBillFeatured(testDb.db, first.id, false)).toBe(true);
    const published = await findFeaturedPublishedBills(testDb.db, 10);
    expect(published.map((row) => row.bill.id)).toEqual([second.id]);
  });

  it("下書きに戻した議案は、指定したままでも公開ページに出ない", async () => {
    await updateBillPublishStatus(testDb.db, second.id, "draft");
    expect(await findFeaturedPublishedBills(testDb.db, 10)).toEqual([]);
  });
});
