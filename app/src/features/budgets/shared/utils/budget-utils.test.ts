import { describe, expect, it } from "vitest";
import { budgetAuditEntry } from "./budget-audit-entries.ts";
import {
  type BudgetForCheck,
  findBudgetPublishBlockerFields,
  findBudgetPublishBlockers,
  findBudgetWarnings,
  toBudgetForCheck,
} from "./budget-checks.ts";
import { getPublicPathsForBudget } from "./public-budget-paths.ts";

// 架空の数字（千円）。
const READY: BudgetForCheck = {
  totalThousandYen: 1_000,
  previousTotalThousandYen: 900,
  asOfDate: "2026-02-05",
  expenditures: [
    { name: "教育費", amountThousandYen: 600, previousAmountThousandYen: 500 },
    { name: "民生費", amountThousandYen: 400, previousAmountThousandYen: 400 },
  ],
  revenues: [
    { name: "県税", amountThousandYen: 700, previousAmountThousandYen: 600 },
    { name: "県債", amountThousandYen: 300, previousAmountThousandYen: 300 },
  ],
  sourceCount: 1,
};

describe("findBudgetPublishBlockers", () => {
  it("総額・時点・歳出・出典がそろえば、公開できる", () => {
    expect(findBudgetPublishBlockers(READY)).toEqual([]);
  });

  it("足りないものを、すべて挙げる", () => {
    expect(
      findBudgetPublishBlockers({
        ...READY,
        totalThousandYen: null,
        asOfDate: null,
        expenditures: [],
        sourceCount: 0,
      })
    ).toEqual([
      "一般会計の総額が入っていません。",
      "いつの時点の数字か（日付）が入っていません。",
      "歳出（分野ごとの金額）が1行も入っていません。",
      "出典（資料の名前・URL・確かめた日）が入っていません。",
    ]);
  });
});

describe("findBudgetPublishBlockerFields", () => {
  it("そろっていれば、空", () => {
    expect(findBudgetPublishBlockerFields(READY)).toEqual({});
  });

  it("足りないものを、フォームの欄の名前で返す", () => {
    expect(
      Object.keys(
        findBudgetPublishBlockerFields({
          ...READY,
          totalThousandYen: null,
          sourceCount: 0,
        })
      )
    ).toEqual(["totalThousandYen", "sources"]);
  });
});

describe("toBudgetForCheck", () => {
  it("保存する中身を、確かめに渡す形にする", () => {
    expect(
      toBudgetForCheck({
        totalThousandYen: READY.totalThousandYen,
        previousTotalThousandYen: READY.previousTotalThousandYen,
        asOfDate: READY.asOfDate,
        lines: { expenditure: READY.expenditures, revenue: READY.revenues },
        sources: [{}],
      })
    ).toEqual(READY);
  });
});

describe("findBudgetWarnings", () => {
  it("合計が総額と合っていれば、何も出さない", () => {
    expect(findBudgetWarnings(READY)).toEqual([]);
  });

  it("行の合計が総額と合わなければ、差を出す", () => {
    expect(
      findBudgetWarnings({
        ...READY,
        expenditures: [
          {
            name: "教育費",
            amountThousandYen: 6_000,
            previousAmountThousandYen: 500,
          },
          {
            name: "民生費",
            amountThousandYen: 400,
            previousAmountThousandYen: 400,
          },
        ],
      })
    ).toEqual([
      "歳出の行の合計（6,400千円）が、総額（1,000千円）と合いません（差 +5,400千円）。",
    ]);
  });

  it("前の年度の金額の合計が、前の年度の総額と合わなければ出す", () => {
    expect(
      findBudgetWarnings({ ...READY, previousTotalThousandYen: 950 })
    ).toEqual([
      "歳出の行の前の年度の金額の合計（900千円）が、前の年度の総額（950千円）と合いません（差 −50千円）。",
      "歳入の行の前の年度の金額の合計（900千円）が、前の年度の総額（950千円）と合いません（差 −50千円）。",
    ]);
  });

  it("前の年度の金額が一部だけ抜けていれば、その行を挙げる", () => {
    expect(
      findBudgetWarnings({
        ...READY,
        revenues: [
          {
            name: "県税",
            amountThousandYen: 700,
            previousAmountThousandYen: null,
          },
          {
            name: "県債",
            amountThousandYen: 300,
            previousAmountThousandYen: 300,
          },
        ],
      })
    ).toEqual([
      "歳入の「県税」に、前の年度の金額が入っていません（前の年度になかった項目なら、そのままで構いません）。",
    ]);
  });

  it("総額がなければ、合計は比べない", () => {
    expect(
      findBudgetWarnings({
        ...READY,
        totalThousandYen: null,
        previousTotalThousandYen: null,
      })
    ).toEqual([]);
  });
});

describe("getPublicPathsForBudget", () => {
  it("トップ・一覧・年度のページ・会期のページを消す", () => {
    expect(
      getPublicPathsForBudget({
        fiscalYear: 2026,
        sessions: [
          { kind: "regular", year: 2026, month: 2 },
          { kind: "regular", year: 2026, month: 2 },
          { kind: "regular", year: 2026, month: 11 },
        ],
      })
    ).toEqual([
      "/",
      "/budgets",
      "/budgets/2026",
      "/sessions/2026-02-regular",
      "/sessions/2026-11-regular",
    ]);
  });

  it("更新情報のフィードは消さない（載せていないため）", () => {
    expect(
      getPublicPathsForBudget({ fiscalYear: 2026, sessions: [] })
    ).not.toContain("/feed.xml");
  });
});

describe("budgetAuditEntry", () => {
  it("対象の文は、年度だけにする", () => {
    expect(
      budgetAuditEntry(
        { id: "admin-1", name: "管理者" },
        { id: 3, fiscalYear: 2026 },
        "budget_published"
      )
    ).toEqual({
      actor: { id: "admin-1", name: "管理者" },
      action: "budget_published",
      target: { type: "budget", id: 3, label: "令和8年度 当初予算" },
    });
  });
});
