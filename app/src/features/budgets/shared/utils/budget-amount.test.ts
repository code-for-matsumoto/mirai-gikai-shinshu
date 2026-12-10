import { describe, expect, it } from "vitest";
import {
  barWidthPercent,
  describeBudgetChange,
  formatBudgetAmount,
  formatBudgetChange,
  formatExactAmount,
  formatShare,
  formatThousandYen,
  withCommas,
} from "./budget-amount.ts";

// 金額の例は、千円の単位のけたの見本（実際の予算の数字ではない）。
describe("formatBudgetAmount", () => {
  it.each([
    [0, "0円"],
    [1, "1千円"],
    [9, "9千円"],
    [10, "1万円"],
    [14, "1万円"],
    [15, "2万円"],
    [12_344, "1,234万円"],
    [99_994, "9,999万円"],
    // 万円でまるめると1億円になるものは、億円で書く。
    [99_996, "1億円"],
    [100_000, "1億円"],
    [1_234_567, "12.3億円"],
    [1_500_000, "15億円"],
    [9_994_999, "99.9億円"],
    // 0.1億円でまるめると100億円になるものは、億円の整数で書く。
    [9_996_000, "100億円"],
    [54_321_000, "543億円"],
    [234_567_890, "2,346億円"],
    [999_949_999, "9,999億円"],
    [999_950_000, "1兆円"],
    [1_000_000_000, "1兆円"],
    [1_234_567_890, "1兆2346億円"],
    [1_100_000_000, "1兆1000億円"],
    [2_000_040_000, "2兆円"],
  ])("%d千円 → %s", (thousandYen, expected) => {
    expect(formatBudgetAmount(thousandYen)).toBe(expected);
  });

  it("負の数・整数でない数は受け付けない", () => {
    expect(() => formatBudgetAmount(-1)).toThrow(RangeError);
    expect(() => formatBudgetAmount(1.5)).toThrow(RangeError);
  });
});

describe("formatExactAmount", () => {
  it.each([
    [0, "0円"],
    [8, "8千円"],
    [1_234_567_891, "1兆2345億6789万1千円"],
    [54_321_098, "543億2109万8千円"],
    [100_000, "1億円"],
    [1_000_000_010, "1兆1万円"],
  ])("%d千円 → %s", (thousandYen, expected) => {
    expect(formatExactAmount(thousandYen)).toBe(expected);
  });
});

describe("formatThousandYen", () => {
  it("3けたごとにカンマを入れ、千円を付ける", () => {
    expect(formatThousandYen(1_234_567_891)).toBe("1,234,567,891千円");
    expect(formatThousandYen(0)).toBe("0千円");
  });
});

describe("withCommas", () => {
  it.each([
    [0, "0"],
    [999, "999"],
    [1000, "1,000"],
    [1234567, "1,234,567"],
  ])("%d → %s", (value, expected) => {
    expect(withCommas(value)).toBe(expected);
  });
});

describe("describeBudgetChange", () => {
  it("増えたときは、まるめた金額と割合に「増」を付ける", () => {
    expect(describeBudgetChange(1_100_000_000, 1_000_000_000)).toEqual({
      direction: "up",
      amountLabel: "1,000億円増",
      rateLabel: "10.0%増",
    });
  });

  it("減ったときは「減」を付ける", () => {
    expect(describeBudgetChange(8_765_000, 10_000_000)).toEqual({
      direction: "down",
      amountLabel: "12.4億円減",
      rateLabel: "12.4%減",
    });
  });

  it("同じなら「増減なし」", () => {
    expect(describeBudgetChange(100_000, 100_000)).toEqual({
      direction: "same",
      amountLabel: "増減なし",
      rateLabel: "0.0%",
    });
  });

  it("前の年度がなければ比べない", () => {
    expect(describeBudgetChange(100_000, null)).toBeNull();
  });

  it("前の年度が0円なら、割合は出さない", () => {
    expect(describeBudgetChange(1_700_000, 0)).toEqual({
      direction: "up",
      amountLabel: "17億円増",
      rateLabel: null,
    });
  });
});

describe("formatBudgetChange", () => {
  it("金額と割合を1つの文にする", () => {
    expect(
      formatBudgetChange(describeBudgetChange(1_053_000_000, 1_000_000_000))
    ).toBe("530億円増（5.3%増）");
    expect(formatBudgetChange(describeBudgetChange(5, 5))).toBe("増減なし");
    expect(formatBudgetChange(describeBudgetChange(5, 0))).toBe("5千円増");
    expect(formatBudgetChange(null)).toBeNull();
  });
});

describe("formatShare", () => {
  it("全体に占める割合を小数1けたで出す", () => {
    expect(formatShare(222_000_000, 1_000_000_000)).toBe("22.2%");
    expect(formatShare(100_000, 1_000_000_000)).toBe("0.0%");
    expect(formatShare(1_000_000_000, 1_000_000_000)).toBe("100.0%");
  });

  it("全体がなければ null", () => {
    expect(formatShare(1, null)).toBeNull();
    expect(formatShare(1, 0)).toBeNull();
  });
});

describe("barWidthPercent", () => {
  it("いちばん多いものを100にする", () => {
    expect(barWidthPercent(200_000_000, 200_000_000)).toBe(100);
    expect(barWidthPercent(100_000_000, 200_000_000)).toBe(50);
  });

  it("0円でなければ、0.5より短くしない", () => {
    expect(barWidthPercent(1, 200_000_000)).toBe(0.5);
    expect(barWidthPercent(0, 200_000_000)).toBe(0);
  });
});
