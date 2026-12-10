import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  type BudgetLineSection,
  type BudgetProjectKind,
  type BudgetStage,
  MAX_FISCAL_YEAR,
  MIN_FISCAL_YEAR,
} from "../types/budget-values.ts";

/** 令和元年度（2019年度）を起点に、年度を「令和8年度」の形にする。 */
const REIWA_FIRST_FISCAL_YEAR = 2019;

/** 年度（西暦）を「令和8年度」の形にする。 */
export function formatFiscalYear(fiscalYear: number): string {
  const reiwaYear = fiscalYear - REIWA_FIRST_FISCAL_YEAR + 1;
  if (reiwaYear < 1) {
    return `${fiscalYear}年度`;
  }
  return `令和${reiwaYear === 1 ? "元" : reiwaYear}年度`;
}

/** 公開ページの URL に使う年度（`/budgets/2026` の `2026`）を読む。読めなければ null。 */
export function parseFiscalYearSlug(slug: string): number | null {
  if (!/^\d{4}$/.test(slug)) {
    return null;
  }
  const year = Number(slug);
  return year >= MIN_FISCAL_YEAR && year <= MAX_FISCAL_YEAR ? year : null;
}

export const BUDGET_STAGE_LABELS: Record<BudgetStage, string> = {
  proposed: "当初予算案（議決の前）",
  enacted: "議決された当初予算",
};

export const BUDGET_SECTION_LABELS: Record<BudgetLineSection, string> = {
  expenditure: "歳出（使いみち）",
  revenue: "歳入（お金の入り）",
};

export const BUDGET_PROJECT_KIND_LABELS: Record<BudgetProjectKind, string> = {
  new: "新しい事業",
  expanded: "広げる事業",
  continuing: "続ける事業",
};

/**
 * いつの時点の数字かを、1つの文にする。
 * - 案: 「令和8年2月5日に発表された当初予算案の数字です。県議会の議決の前の案で、審議で変わることがあります。」
 * - 議決後: 「令和8年3月17日に県議会で議決された当初予算の数字です。」
 * 日付がなければ、時点の分からない文にはせず null を返す（公開できない）。
 */
export function describeBudgetAsOf(
  stage: BudgetStage,
  asOfDate: string | null
): string | null {
  if (!asOfDate) {
    return null;
  }
  const date = formatJapaneseDate(asOfDate);
  return stage === "proposed"
    ? `${date}に発表された当初予算案の数字です。県議会の議決の前の案で、審議で変わることがあります。`
    : `${date}に県議会で議決された当初予算の数字です。`;
}

/** 管理画面の「いつの時点か」の欄の補足に出す、日付の意味。 */
export const BUDGET_AS_OF_HINT: Record<BudgetStage, string> = {
  proposed: "案のときは、県が当初予算案を発表した日（資料の日付）",
  enacted: "議決後のときは、県議会が当初予算を議決した日",
};
