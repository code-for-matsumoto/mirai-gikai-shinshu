import { describe, expect, it } from "vitest";
import { buildBudgetLineViews } from "./budget-view.ts";

// 架空の数字（千円）。
describe("buildBudgetLineViews", () => {
  const views = buildBudgetLineViews(
    [
      {
        name: "見本の費目A",
        amountThousandYen: 100_000,
        previousAmountThousandYen: 80_000,
      },
      {
        name: "見本の費目B",
        amountThousandYen: 400_000,
        previousAmountThousandYen: null,
      },
      {
        name: "見本の費目C",
        amountThousandYen: 100_000,
        previousAmountThousandYen: 120_000,
      },
    ],
    600_000
  );

  it("金額の多い順に並べ、同じ金額は入れた順のまま", () => {
    expect(views.map((view) => view.name)).toEqual([
      "見本の費目B",
      "見本の費目A",
      "見本の費目C",
    ]);
  });

  it("まるめた金額・千円の金額・割合・棒の長さを付ける", () => {
    expect(views[0]).toMatchObject({
      amountLabel: "4億円",
      exactLabel: "400,000千円",
      previousLabel: null,
      shareLabel: "66.7%",
      changeLabel: null,
      barWidth: 100,
    });
    expect(views[1]).toMatchObject({
      amountLabel: "1億円",
      previousLabel: "8,000万円",
      previousExactLabel: "80,000千円",
      shareLabel: "16.7%",
      changeLabel: "2,000万円増（25.0%増）",
      barWidth: 25,
    });
    expect(views[2].changeLabel).toBe("2,000万円減（16.7%減）");
  });

  it("前の年度の棒も、同じものさしで長さを付ける", () => {
    expect(views[0].previousBarWidth).toBeNull();
    expect(views[1].previousBarWidth).toBe(20);
    expect(views[2].previousBarWidth).toBe(30);
  });

  it("前の年度の方が多い行があれば、それを100にする", () => {
    const [view] = buildBudgetLineViews(
      [
        {
          name: "見本の費目D",
          amountThousandYen: 50_000,
          previousAmountThousandYen: 200_000,
        },
      ],
      50_000
    );
    expect(view).toMatchObject({ barWidth: 25, previousBarWidth: 100 });
  });

  it("行がなければ空", () => {
    expect(buildBudgetLineViews([], null)).toEqual([]);
  });
});
