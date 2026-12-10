import { bills } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Bill } from "#src/features/bills/server/repositories/bill-repository.ts";
import type { BillKind } from "#src/features/bills/shared/types/bill-values.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { BudgetContentValues } from "../../shared/utils/budget-form.ts";
import {
  createBudget,
  findBudgetBillCandidatesForAdmin,
  findBudgetBillIdsForAdmin,
  findBudgetDetailForAdmin,
  findBudgetsForAdmin,
  findPublishedBudgetBills,
  findPublishedBudgetBySessionId,
  findPublishedBudgetDetail,
  findPublishedBudgets,
  publishBudget,
  saveBudgetContent,
  unpublishBudget,
} from "./budget-repository.ts";

const SOURCE = "https://example.com/budget/source.html";

// 数字は架空のもの（千円）。
function content(
  overrides: Partial<BudgetContentValues> = {}
): BudgetContentValues {
  return {
    stage: "proposed",
    asOfDate: "2026-02-05",
    totalThousandYen: 1_000,
    previousTotalThousandYen: 900,
    note: null,
    sessionId: null,
    lines: {
      expenditure: [
        {
          name: "見本の費目A",
          amountThousandYen: 600,
          previousAmountThousandYen: 500,
        },
        {
          name: "見本の費目B",
          amountThousandYen: 400,
          previousAmountThousandYen: 400,
        },
      ],
      revenue: [
        {
          name: "見本の収入A",
          amountThousandYen: 1_000,
          previousAmountThousandYen: 900,
        },
      ],
    },
    projects: [
      {
        name: "見本の事業",
        kind: "new",
        amountThousandYen: 50,
        description: "見本の説明",
      },
    ],
    sources: [{ title: "見本の資料", url: SOURCE, checkedOn: "2026-02-06" }],
    billIds: [],
    ...overrides,
  };
}

describe("budget-repository", () => {
  let testDb: TestDb;
  let february: AssemblySession;
  let nextFebruary: AssemblySession;
  let oldSession: AssemblySession;
  const billsByName = new Map<string, Bill>();

  async function addBill(
    session: AssemblySession,
    number: number,
    kind: BillKind,
    published: boolean
  ): Promise<Bill> {
    const [bill] = await testDb.db
      .insert(bills)
      .values({
        sessionId: session.id,
        numberSeries: "governor",
        number,
        title: `見本の議案（${session.year}年${session.month}月 第${number}号）`,
        kind,
        submitter: "governor",
        sourceUrl: SOURCE,
        publishStatus: published ? "published" : "draft",
        publishedAt: published ? "2026-02-10T00:00:00Z" : null,
      })
      .returning();
    return bill;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    february = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 2,
      sourceUrl: SOURCE,
    });
    nextFebruary = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2027,
      month: 2,
      sourceUrl: SOURCE,
    });
    oldSession = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2025,
      month: 11,
      sourceUrl: SOURCE,
    });
    billsByName.set("feb-1", await addBill(february, 1, "budget", true));
    billsByName.set("feb-2", await addBill(february, 2, "budget", false));
    billsByName.set("feb-30", await addBill(february, 30, "ordinance", true));
    billsByName.set("next-1", await addBill(nextFebruary, 1, "budget", true));
    billsByName.set("old-1", await addBill(oldSession, 1, "budget", true));
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  function billId(name: string): number {
    return (billsByName.get(name) as Bill).id;
  }

  it("年度を足すと下書きで入り、同じ年度は2つ作れない", async () => {
    const created = await createBudget(testDb.db, 2030);
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.budget.publishStatus).toBe("draft");
      expect(created.budget.totalThousandYen).toBeNull();
    }
    expect(await createBudget(testDb.db, 2030)).toEqual({
      ok: false,
      errors: { fiscalYear: "この年度の当初予算は、もうあります" },
    });
  });

  it("中身を保存すると、行を入れた順に置き換え、ない議案は結びつけない", async () => {
    const created = await createBudget(testDb.db, 2026);
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    const id = created.budget.id;
    await saveBudgetContent(testDb.db, id, {
      fiscalYear: null,
      content: content({
        sessionId: february.id,
        billIds: [billId("feb-1"), billId("feb-2"), 99_999],
      }),
    });
    // 2回目の保存で、行は置き換わる（重ならない）。
    const saved = await saveBudgetContent(testDb.db, id, {
      fiscalYear: null,
      content: content({
        sessionId: february.id,
        projects: [],
        billIds: [billId("feb-1"), billId("feb-2"), 99_999],
      }),
    });
    expect(saved?.ok).toBe(true);
    const detail = await findBudgetDetailForAdmin(testDb.db, id);
    expect(detail?.lines.expenditure.map((line) => line.name)).toEqual([
      "見本の費目A",
      "見本の費目B",
    ]);
    expect(detail?.lines.revenue.map((line) => line.position)).toEqual([0]);
    expect(detail?.projects).toEqual([]);
    expect(detail?.sources.map((source) => source.title)).toEqual([
      "見本の資料",
    ]);
    expect(detail?.session?.id).toBe(february.id);
    expect((await findBudgetBillIdsForAdmin(testDb.db, id)).sort()).toEqual(
      [billId("feb-1"), billId("feb-2")].sort()
    );
  });

  it("D1 の値の上限を超える行の数でも保存できる", async () => {
    const created = await createBudget(testDb.db, 2031);
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    const many = Array.from({ length: 30 }, (_, index) => ({
      name: `見本の費目${index}`,
      amountThousandYen: index,
      previousAmountThousandYen: null,
    }));
    const saved = await saveBudgetContent(testDb.db, created.budget.id, {
      fiscalYear: null,
      content: content({ lines: { expenditure: many, revenue: many } }),
    });
    expect(saved?.ok).toBe(true);
    const detail = await findBudgetDetailForAdmin(testDb.db, created.budget.id);
    expect(detail?.lines.expenditure).toHaveLength(30);
    expect(detail?.lines.revenue).toHaveLength(30);
  });

  it("年度は下書きの間だけ変えられ、ほかの年度と重なれば誤りを返す", async () => {
    const created = await createBudget(testDb.db, 2032);
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    const id = created.budget.id;
    expect(
      await saveBudgetContent(testDb.db, id, {
        fiscalYear: 2030,
        content: content(),
      })
    ).toEqual({
      ok: false,
      errors: { fiscalYear: "この年度の当初予算は、もうあります" },
    });
    const moved = await saveBudgetContent(testDb.db, id, {
      fiscalYear: 2033,
      content: content(),
    });
    expect(moved?.ok && moved.budget.fiscalYear).toBe(2033);

    expect(await publishBudget(testDb.db, id)).toBe(true);
    const kept = await saveBudgetContent(testDb.db, id, {
      fiscalYear: 2034,
      content: content(),
    });
    expect(kept?.ok && kept.budget.fiscalYear).toBe(2033);
    expect(
      await saveBudgetContent(testDb.db, 99_999, {
        fiscalYear: null,
        content: content(),
      })
    ).toBeNull();
  });

  it("総額か時点のない下書きは公開できない", async () => {
    const created = await createBudget(testDb.db, 2040);
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    expect(await publishBudget(testDb.db, created.budget.id)).toBe(false);
    await saveBudgetContent(testDb.db, created.budget.id, {
      fiscalYear: null,
      content: content({ asOfDate: null }),
    });
    expect(await publishBudget(testDb.db, created.budget.id)).toBe(false);
  });

  it("公開ページ用の読み出しは、下書きの予算を返さない", async () => {
    const draft = await createBudget(testDb.db, 2041);
    if (!draft.ok) {
      throw new Error("作れなかった");
    }
    await saveBudgetContent(testDb.db, draft.budget.id, {
      fiscalYear: null,
      content: content({ sessionId: oldSession.id }),
    });
    expect(await findPublishedBudgetDetail(testDb.db, 2041)).toBeNull();
    expect(
      (await findPublishedBudgets(testDb.db)).map((budget) => budget.fiscalYear)
    ).not.toContain(2041);
    expect(
      await findPublishedBudgetBySessionId(testDb.db, oldSession.id)
    ).toBeNull();
    // 管理画面用には出る。
    expect(
      (await findBudgetsForAdmin(testDb.db)).map((budget) => budget.fiscalYear)
    ).toContain(2041);
  });

  it("公開すると公開ページ用に出て、非公開に戻すと出なくなる", async () => {
    const [budget] = (await findBudgetsForAdmin(testDb.db)).filter(
      (row) => row.fiscalYear === 2026
    );
    expect(await publishBudget(testDb.db, budget.id)).toBe(true);
    // 2回目は変わらない（操作の記録を重ねないため）。
    expect(await publishBudget(testDb.db, budget.id)).toBe(false);

    const detail = await findPublishedBudgetDetail(testDb.db, 2026);
    expect(detail?.budget.publishedAt).not.toBeNull();
    expect(detail?.lines.expenditure).toHaveLength(2);
    expect(
      (await findPublishedBudgetBySessionId(testDb.db, february.id))?.id
    ).toBe(budget.id);

    expect(await unpublishBudget(testDb.db, budget.id)).toBe(true);
    expect(await unpublishBudget(testDb.db, budget.id)).toBe(false);
    expect(await findPublishedBudgetDetail(testDb.db, 2026)).toBeNull();
    const after = await findBudgetDetailForAdmin(testDb.db, budget.id);
    expect(after?.budget.publishedAt).toBeNull();
  });

  it("公開ページの関係する議案は、公開している議案だけ", async () => {
    const [budget] = (await findBudgetsForAdmin(testDb.db)).filter(
      (row) => row.fiscalYear === 2026
    );
    const rows = await findPublishedBudgetBills(testDb.db, budget.id);
    expect(rows.map((row) => row.bill.id)).toEqual([billId("feb-1")]);
  });

  it("議案の候補は、その年度の会期の予算の議案と、結びつけている議案", async () => {
    const candidates = await findBudgetBillCandidatesForAdmin(testDb.db, 2026, [
      billId("feb-30"),
    ]);
    expect(candidates.map((row) => row.bill.id)).toEqual([
      billId("feb-1"),
      billId("feb-2"),
      billId("feb-30"),
      billId("next-1"),
    ]);
  });
});
