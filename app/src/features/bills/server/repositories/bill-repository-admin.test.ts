import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  countBillsBySession,
  createBill,
  findBillDetailForAdmin,
  findBillPathSources,
  findBillsForAdmin,
  findPublishedBillsBySessionId,
  publishBills,
  publishDraftBillsInSession,
  updateBillForAdmin,
  updateBillPublishStatus,
} from "./bill-repository.ts";

// 管理画面で使う読み書き（一覧の絞り込み・編集・まとめて公開）。

const PAGE = "https://www.pref.nagano.lg.jp/gikai/example/bills.html";

let testDb: TestDb;
let november: number;
let september: number;

beforeAll(async () => {
  testDb = await createTestDb();
  // 古い会期から作る（ID の順と会期の順を逆にしないため、並びは年・月で確かめる）。
  september = (
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sourceUrl: PAGE,
    })
  ).id;
  november = (
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: PAGE,
    })
  ).id;
});

afterAll(async () => {
  await testDb.dispose();
});

async function bill(
  sessionId: number,
  numberSeries: "governor" | "member",
  number: number,
  kind: "budget" | "opinion" = "budget"
) {
  return createBill(testDb.db, {
    sessionId,
    numberSeries,
    number,
    title: `議案 ${sessionId}-${numberSeries}-${number}`,
    kind,
    submitter: numberSeries,
    sourceUrl: PAGE,
  });
}

describe("findBillsForAdmin・countBillsBySession", () => {
  it("会期の新しい順、番号の順に返し、会期・公開の状態・種類で絞れる", async () => {
    const s1 = await bill(september, "governor", 1);
    const n2 = await bill(november, "governor", 2);
    const nMember = await bill(november, "member", 1, "opinion");
    const n1 = await bill(november, "governor", 1);
    await updateBillPublishStatus(testDb.db, n2.id, "published");

    expect((await findBillsForAdmin(testDb.db)).map((b) => b.id)).toEqual([
      n1.id,
      n2.id,
      nMember.id,
      s1.id,
    ]);
    expect(
      (await findBillsForAdmin(testDb.db, { sessionId: september })).map(
        (b) => b.id
      )
    ).toEqual([s1.id]);
    expect(
      (
        await findBillsForAdmin(testDb.db, {
          sessionId: november,
          publishStatus: "draft",
        })
      ).map((b) => b.id)
    ).toEqual([n1.id, nMember.id]);
    expect(
      (await findBillsForAdmin(testDb.db, { kind: "opinion" })).map((b) => b.id)
    ).toEqual([nMember.id]);

    const counts = await countBillsBySession(testDb.db);
    expect(counts.get(november)).toEqual({ total: 3, draft: 2, published: 1 });
    expect(counts.get(september)).toEqual({ total: 1, draft: 1, published: 0 });
  });
});

describe("updateBillForAdmin", () => {
  it("編集した値と、種類を手で直した印を書く", async () => {
    const target = await bill(november, "governor", 50);
    await updateBillForAdmin(testDb.db, target.id, {
      title: "直した件名",
      kind: "case",
      kindSetManually: true,
      submittingCommittee: null,
      introducedOn: "2026-11-26",
      decidedOn: "2026-12-11",
      result: "passed_as_is",
      sourceUrl: `${PAGE}#fixed`,
    });
    const detail = await findBillDetailForAdmin(testDb.db, target.id);
    expect(detail?.bill).toMatchObject({
      title: "直した件名",
      kind: "case",
      kindSetManually: true,
      decidedOn: "2026-12-11",
      result: "passed_as_is",
      sourceUrl: `${PAGE}#fixed`,
      publishStatus: "draft",
    });
  });
});

describe("publishBills・publishDraftBillsInSession", () => {
  it("選んだ下書きを公開し、公開した議案だけを返す", async () => {
    const a = await bill(september, "governor", 10);
    const b = await bill(september, "governor", 11);
    await updateBillPublishStatus(testDb.db, b.id, "published");

    const changed = await publishBills(testDb.db, [a.id, b.id, a.id]);
    expect(changed).toEqual([
      {
        id: a.id,
        sessionId: september,
        numberSeries: "governor",
        number: 10,
        title: a.title,
      },
    ]);
    const published = await findPublishedBillsBySessionId(testDb.db, september);
    expect(published.map((row) => row.id)).toEqual(
      expect.arrayContaining([a.id, b.id])
    );
  });

  it("100件を超えても、まとめて公開できる", async () => {
    const created = [];
    for (let number = 100; number < 205; number += 1) {
      created.push(await bill(september, "member", number, "opinion"));
    }
    const changed = await publishBills(
      testDb.db,
      created.map((row) => row.id)
    );
    expect(changed).toHaveLength(105);
  });

  it("会期の下書きを全部公開する。ほかの会期は変えない", async () => {
    const changed = await publishDraftBillsInSession(testDb.db, november);
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.every((row) => row.sessionId === november)).toBe(true);
    expect(
      await findBillsForAdmin(testDb.db, {
        sessionId: november,
        publishStatus: "draft",
      })
    ).toEqual([]);
    expect(
      (await countBillsBySession(testDb.db)).get(september)?.draft
    ).toBeGreaterThan(0);
  });
});

describe("findBillPathSources", () => {
  it("議案と会期の値を返す（下書きも）", async () => {
    const target = await bill(september, "governor", 300);
    expect(
      await findBillPathSources(testDb.db, [target.id, target.id])
    ).toEqual([
      {
        bill: { id: target.id, numberSeries: "governor", number: 300 },
        session: { id: september, kind: "regular", year: 2026, month: 9 },
      },
    ]);
    expect(await findBillPathSources(testDb.db, [])).toEqual([]);
  });
});
