import {
  barWidthPercent,
  type BudgetChange,
  describeBudgetChange,
  formatBudgetAmount,
  formatBudgetChange,
  formatShare,
  formatThousandYen,
} from "./budget-amount.ts";

/**
 * 公開ページの表とグラフに出す行を作る（純粋関数）。
 * 金額の多い順に並べ（同じなら入れた順）、まるめた金額・千円の金額・割合・前の年度との増減と、
 * 横棒の長さを付ける。表とグラフは、同じ行から描く（数字が食い違わないように）。
 */

export type BudgetLineInput = {
  name: string;
  amountThousandYen: number;
  previousAmountThousandYen: number | null;
};

export type BudgetLineView = {
  name: string;
  /** まるめた金額（「2,346億円」）。 */
  amountLabel: string;
  /** 千円の単位の金額（「234,567,890千円」）。 */
  exactLabel: string;
  /** 前の年度の金額（まるめたもの）。なければ null。 */
  previousLabel: string | null;
  previousExactLabel: string | null;
  /** 総額に占める割合（「22.2%」）。 */
  shareLabel: string | null;
  change: BudgetChange | null;
  /** 「540億円増（5.3%増）」。比べられなければ null。 */
  changeLabel: string | null;
  /** 横棒の長さ（今年度と前の年度を通して、いちばん多い金額を100とした割合）。 */
  barWidth: number;
  /** 前の年度の横棒の長さ（同じものさし）。前の年度の金額がなければ null。 */
  previousBarWidth: number | null;
};

export function buildBudgetLineViews(
  lines: BudgetLineInput[],
  total: number | null
): BudgetLineView[] {
  const sorted = lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) =>
        b.line.amountThousandYen - a.line.amountThousandYen || a.index - b.index
    )
    .map(({ line }) => line);
  // 今年度と前の年度の棒を同じものさしで描くため、両方を通した最大を100にする。
  const max = Math.max(
    0,
    ...sorted.map((line) =>
      Math.max(line.amountThousandYen, line.previousAmountThousandYen ?? 0)
    )
  );
  return sorted.map((line) => {
    const previous = line.previousAmountThousandYen;
    const change = describeBudgetChange(line.amountThousandYen, previous);
    return {
      name: line.name,
      amountLabel: formatBudgetAmount(line.amountThousandYen),
      exactLabel: formatThousandYen(line.amountThousandYen),
      previousLabel: previous === null ? null : formatBudgetAmount(previous),
      previousExactLabel:
        previous === null ? null : formatThousandYen(previous),
      shareLabel: formatShare(line.amountThousandYen, total),
      change,
      changeLabel: formatBudgetChange(change),
      barWidth: barWidthPercent(line.amountThousandYen, max),
      previousBarWidth:
        previous === null ? null : barWidthPercent(previous, max),
    };
  });
}
