import { formatThousandYen, withCommas } from "./budget-amount.ts";

/**
 * 当初予算を公開する前の確かめ（純粋関数）。
 * - blockers: これが残っている間は公開できない（総額・時点・歳出・出典がない）
 * - warnings: 公開はできるが、管理者に見てほしいこと（合計が総額と合わない など）。
 *   県の資料の表は、行の合計が総額と一致するので、合わなければ写し間違いを疑う
 */

export type BudgetForCheck = {
  totalThousandYen: number | null;
  previousTotalThousandYen: number | null;
  asOfDate: string | null;
  expenditures: {
    name: string;
    amountThousandYen: number;
    previousAmountThousandYen: number | null;
  }[];
  revenues: {
    name: string;
    amountThousandYen: number;
    previousAmountThousandYen: number | null;
  }[];
  sourceCount: number;
};

/** 公開できない理由と、その理由に当たるフォームの欄の名前。 */
function listBlockers(
  budget: BudgetForCheck
): { field: string; message: string }[] {
  const blockers: { field: string; message: string }[] = [];
  if (budget.totalThousandYen === null) {
    blockers.push({
      field: "totalThousandYen",
      message: "一般会計の総額が入っていません。",
    });
  }
  if (budget.asOfDate === null) {
    blockers.push({
      field: "asOfDate",
      message: "いつの時点の数字か（日付）が入っていません。",
    });
  }
  if (budget.expenditures.length === 0) {
    blockers.push({
      field: "expenditures",
      message: "歳出（分野ごとの金額）が1行も入っていません。",
    });
  }
  if (budget.sourceCount === 0) {
    blockers.push({
      field: "sources",
      message: "出典（資料の名前・URL・確かめた日）が入っていません。",
    });
  }
  return blockers;
}

/** 公開できない理由。なければ空の配列。 */
export function findBudgetPublishBlockers(budget: BudgetForCheck): string[] {
  return listBlockers(budget).map((blocker) => blocker.message);
}

/**
 * 公開している予算を保存するときの、欄ごとの誤り（公開できない内容にはしない）。
 * なければ空のオブジェクト。
 */
export function findBudgetPublishBlockerFields(
  budget: BudgetForCheck
): Record<string, string> {
  return Object.fromEntries(
    listBlockers(budget).map((blocker) => [
      blocker.field,
      `公開しているので、空にできません。${blocker.message}`,
    ])
  );
}

/** 保存する中身から、確かめに渡す形を作る。 */
export function toBudgetForCheck(content: {
  totalThousandYen: number | null;
  previousTotalThousandYen: number | null;
  asOfDate: string | null;
  lines: {
    expenditure: BudgetForCheck["expenditures"];
    revenue: BudgetForCheck["revenues"];
  };
  sources: unknown[];
}): BudgetForCheck {
  return {
    totalThousandYen: content.totalThousandYen,
    previousTotalThousandYen: content.previousTotalThousandYen,
    asOfDate: content.asOfDate,
    expenditures: content.lines.expenditure,
    revenues: content.lines.revenue,
    sourceCount: content.sources.length,
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function describeGap(
  rowsLabel: string,
  rowsTotal: number,
  totalLabel: string,
  total: number
): string {
  const gap = rowsTotal - total;
  return `${rowsLabel}の合計（${formatThousandYen(rowsTotal)}）が、${totalLabel}（${formatThousandYen(total)}）と合いません（差 ${gap > 0 ? "+" : "−"}${withCommas(Math.abs(gap))}千円）。`;
}

/** 見てほしいこと。なければ空の配列。 */
export function findBudgetWarnings(budget: BudgetForCheck): string[] {
  const warnings: string[] = [];
  const sections = [
    { label: "歳出", rows: budget.expenditures },
    { label: "歳入", rows: budget.revenues },
  ];
  for (const { label, rows } of sections) {
    if (rows.length === 0) {
      continue;
    }
    if (budget.totalThousandYen !== null) {
      const rowsTotal = sum(rows.map((row) => row.amountThousandYen));
      if (rowsTotal !== budget.totalThousandYen) {
        warnings.push(
          describeGap(
            `${label}の行`,
            rowsTotal,
            "総額",
            budget.totalThousandYen
          )
        );
      }
    }
    const previous = rows.map((row) => row.previousAmountThousandYen);
    const filled = previous.filter((value): value is number => value !== null);
    if (filled.length > 0 && filled.length < rows.length) {
      const missing = rows
        .filter((row) => row.previousAmountThousandYen === null)
        .map((row) => `「${row.name}」`)
        .join("・");
      warnings.push(
        `${label}の${missing}に、前の年度の金額が入っていません（前の年度になかった項目なら、そのままで構いません）。`
      );
    }
    if (
      budget.previousTotalThousandYen !== null &&
      filled.length === rows.length
    ) {
      const previousTotal = sum(filled);
      if (previousTotal !== budget.previousTotalThousandYen) {
        warnings.push(
          describeGap(
            `${label}の行の前の年度の金額`,
            previousTotal,
            "前の年度の総額",
            budget.previousTotalThousandYen
          )
        );
      }
    }
  }
  return warnings;
}
