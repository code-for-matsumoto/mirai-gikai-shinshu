import { bills } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createBudget,
  publishBudget,
  saveBudgetContent,
} from "../repositories/budget-repository.ts";
import {
  loadBudgetPage,
  loadBudgetSummaries,
  loadLatestBudgetSummary,
  loadSessionBudgetSummary,
} from "./public-budget-pages.ts";

const SOURCE = "https://example.com/budget/source.html";

describe("public-budget-pages", () => {
  let testDb: TestDb;
  let february: AssemblySession;

  async function addBudget(
    fiscalYear: number,
    options: { publish: boolean; sessionId?: number; billIds?: number[] }
  ): Promise<void> {
    const created = await createBudget(testDb.db, fiscalYear);
    if (!created.ok) {
      throw new Error("年度を足せませんでした");
    }
    // 数字は架空のもの（千円）。
    await saveBudgetContent(testDb.db, created.budget.id, {
      fiscalYear: null,
      content: {
        stage: "proposed",
        asOfDate: `${fiscalYear}-02-05`,
        totalThousandYen: 1_000_000,
        previousTotalThousandYen: 900_000,
        note: null,
        sessionId: options.sessionId ?? null,
        lines: {
          expenditure: [
            {
              name: "見本の費目A",
              amountThousandYen: 300_000,
              previousAmountThousandYen: 300_000,
            },
            {
              name: "見本の費目B",
              amountThousandYen: 700_000,
              previousAmountThousandYen: 600_000,
            },
          ],
          revenue: [],
        },
        projects: [
          {
            name: "見本の事業",
            kind: "new",
            amountThousandYen: null,
            description: "見本の説明",
          },
        ],
        sources: [
          {
            title: "見本の資料",
            url: SOURCE,
            checkedOn: `${fiscalYear}-02-06`,
          },
        ],
        billIds: options.billIds ?? [],
      },
    });
    if (options.publish) {
      await publishBudget(testDb.db, created.budget.id);
    }
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    february = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 2,
      sourceUrl: SOURCE,
    });
    const [publishedBill, draftBill] = await testDb.db
      .insert(bills)
      .values(
        [
          { number: 1, publishStatus: "published" as const },
          { number: 2, publishStatus: "draft" as const },
        ].map((bill) => ({
          sessionId: february.id,
          numberSeries: "governor" as const,
          number: bill.number,
          title: `見本の予算の議案 第${bill.number}号`,
          kind: "budget" as const,
          submitter: "governor" as const,
          sourceUrl: SOURCE,
          publishStatus: bill.publishStatus,
          publishedAt:
            bill.publishStatus === "published" ? "2026-02-10T00:00:00Z" : null,
        }))
      )
      .returning();
    await addBudget(2026, {
      publish: true,
      sessionId: february.id,
      billIds: [publishedBill.id, draftBill.id],
    });
    // 下書きの年度（公開ページには出ない）。
    await addBudget(2027, { publish: false });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("一覧とトップには、公開している年度だけを出す", async () => {
    expect(
      (await loadBudgetSummaries(testDb.db)).map((item) => item.fiscalYear)
    ).toEqual([2026]);
    expect(await loadLatestBudgetSummary(testDb.db)).toMatchObject({
      fiscalYear: 2026,
      fiscalYearLabel: "令和8年度",
      totalLabel: "10億円",
      changeLabel: "1億円増（11.1%増）",
    });
  });

  it("年度のページは、分野を金額の多い順に並べ、公開している議案だけを出す", async () => {
    const page = await loadBudgetPage(testDb.db, "2026");
    expect(page?.budget.asOfText).toContain("令和8年2月5日");
    expect(page?.expenditures.map((line) => line.name)).toEqual([
      "見本の費目B",
      "見本の費目A",
    ]);
    expect(page?.bills.map((bill) => bill.numberLabel)).toEqual(["第1号"]);
    expect(page?.session).toMatchObject({
      slug: "2026-02-regular",
      questionNoticeCount: 0,
      petitionCount: 0,
    });
  });

  it("下書きの年度と、読めない年度は null（404）", async () => {
    expect(await loadBudgetPage(testDb.db, "2027")).toBeNull();
    expect(await loadBudgetPage(testDb.db, "abcd")).toBeNull();
    expect(await loadBudgetPage(testDb.db, "1999")).toBeNull();
  });

  it("会期のページには、その会期に結びつけた公開している予算を出す", async () => {
    expect(
      await loadSessionBudgetSummary(testDb.db, "2026-02-regular")
    ).toMatchObject({ fiscalYear: 2026 });
    expect(
      await loadSessionBudgetSummary(testDb.db, "2026-11-regular")
    ).toBeNull();
  });
});
