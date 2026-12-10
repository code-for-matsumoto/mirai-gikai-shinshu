import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { formatBillNumber } from "../../shared/utils/bill-number.ts";
import {
  type Bill,
  countPublishedBillsBySession,
  createBill,
  findPublishedBillDetailByNumber,
  findRecentlyDecidedPublishedBills,
  type NewBill,
  replaceBillDeliberationSteps,
  updateBillPublishStatus,
} from "./bill-repository.ts";

// 公開ページ（トップ・会期・議案の詳細）が使う読み出し。
// 公開ページ用の関数が、下書きを返さないことを確かめる。

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";

describe("bill-repository（公開ページ用の読み出し）", () => {
  let testDb: TestDb;
  let november: AssemblySession;
  let september: AssemblySession;
  let emptySession: AssemblySession;
  const created = new Map<string, Bill>();

  async function addBill(
    session: AssemblySession,
    key: string,
    input: Omit<NewBill, "sessionId" | "sourceUrl">,
    publish: boolean
  ): Promise<Bill> {
    const bill = await createBill(testDb.db, {
      ...input,
      sessionId: session.id,
      sourceUrl: SOURCE,
    });
    if (publish) {
      await updateBillPublishStatus(testDb.db, bill.id, "published");
    }
    created.set(key, bill);
    return bill;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
    september = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
      sourceUrl: SOURCE,
    });
    emptySession = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 6,
      sourceUrl: SOURCE,
    });

    const governor = { submitter: "governor", kind: "case" } as const;
    const member = { submitter: "member", kind: "opinion" } as const;
    await addBill(
      november,
      "11-第1号",
      { ...governor, numberSeries: "governor", number: 1, title: "予算案" },
      true
    );
    await addBill(
      november,
      "11-議第2号",
      {
        ...member,
        numberSeries: "member",
        number: 2,
        title: "意見書（案）2",
        decidedOn: "2026-12-04",
        result: "passed_as_is",
      },
      true
    );
    await addBill(
      november,
      "11-第35号",
      {
        ...governor,
        numberSeries: "governor",
        number: 35,
        title: "人事案",
        introducedOn: "2026-12-01",
        decidedOn: "2026-12-04",
        result: "consented",
      },
      true
    );
    // 下書き。議決済みでも、公開ページ用の関数には出ない。
    await addBill(
      november,
      "11-議第1号",
      {
        ...member,
        numberSeries: "member",
        number: 1,
        title: "下書きの意見書（案）",
        decidedOn: "2026-12-04",
        result: "passed_as_is",
      },
      false
    );
    await addBill(
      september,
      "9-第1号",
      {
        ...governor,
        numberSeries: "governor",
        number: 1,
        title: "9月の議案",
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "passed",
      },
      true
    );
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  describe("findPublishedBillDetailByNumber", () => {
    it("会期・区分・連番で、公開した議案の詳細と会期・経過を返す", async () => {
      const bill = created.get("11-第35号");
      if (!bill) throw new Error("準備できていない");
      await replaceBillDeliberationSteps(testDb.db, bill.id, [
        { step: "decided", occurredOn: "2026-12-04", result: "consented" },
        { step: "introduced", occurredOn: "2026-12-01" },
      ]);

      const detail = await findPublishedBillDetailByNumber(testDb.db, {
        sessionId: november.id,
        numberSeries: "governor",
        number: 35,
      });

      expect(detail?.bill.title).toBe("人事案");
      expect(detail?.session.id).toBe(november.id);
      expect(detail?.steps.map((step) => step.step)).toEqual([
        "introduced",
        "decided",
      ]);
    });

    it("下書きの議案は返さない", async () => {
      expect(
        await findPublishedBillDetailByNumber(testDb.db, {
          sessionId: november.id,
          numberSeries: "member",
          number: 1,
        })
      ).toBeNull();
    });

    it("別の会期の同じ番号や、ない番号は返さない", async () => {
      expect(
        await findPublishedBillDetailByNumber(testDb.db, {
          sessionId: emptySession.id,
          numberSeries: "governor",
          number: 1,
        })
      ).toBeNull();
      expect(
        await findPublishedBillDetailByNumber(testDb.db, {
          sessionId: november.id,
          numberSeries: "governor",
          number: 99,
        })
      ).toBeNull();
    });
  });

  describe("findRecentlyDecidedPublishedBills", () => {
    it("議決された公開の議案を、議決日の新しい順・同じ日は番号の順に返す", async () => {
      const rows = await findRecentlyDecidedPublishedBills(testDb.db, 10);

      expect(
        rows.map(
          ({ bill, session }) =>
            `${session.month}月 ${formatBillNumber({ series: bill.numberSeries, number: bill.number })} ${bill.decidedOn}`
        )
      ).toEqual([
        "11月 第35号 2026-12-04",
        "11月 議第2号 2026-12-04",
        "9月 第1号 2026-10-14",
      ]);
    });

    it("件数の上限を守る", async () => {
      expect(
        await findRecentlyDecidedPublishedBills(testDb.db, 1)
      ).toHaveLength(1);
    });
  });

  describe("countPublishedBillsBySession", () => {
    it("会期ごとに、公開した議案だけを数える", async () => {
      const counts = await countPublishedBillsBySession(testDb.db);
      const bySession = new Map(
        counts.map(({ sessionId, count }) => [sessionId, count])
      );

      expect(bySession.get(november.id)).toBe(3);
      expect(bySession.get(september.id)).toBe(1);
      expect(bySession.has(emptySession.id)).toBe(false);
    });
  });
});
