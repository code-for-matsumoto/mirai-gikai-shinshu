import {
  type AssemblySession,
  findAssemblySessions,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import type { BillPublishStatus } from "#src/features/bills/shared/types/bill-values.ts";
import type { Database } from "#src/lib/database.ts";
import {
  MAX_BUDGET_LINES_PER_SECTION,
  MAX_BUDGET_PROJECTS,
  MAX_BUDGET_SOURCES,
  type BudgetProjectKind,
  type BudgetPublishStatus,
  type BudgetStage,
} from "../../shared/types/budget-values.ts";
import {
  formatBudgetAmount,
  withCommas,
} from "../../shared/utils/budget-amount.ts";
import {
  findBudgetPublishBlockers,
  findBudgetWarnings,
} from "../../shared/utils/budget-checks.ts";
import { formRowCount } from "../../shared/utils/budget-form.ts";
import {
  BUDGET_STAGE_LABELS,
  formatFiscalYear,
} from "../../shared/utils/budget-labels.ts";
import { getPublicBudgetPath } from "../../shared/utils/public-budget-paths.ts";
import {
  type BudgetLine,
  findBudgetBillCandidatesForAdmin,
  findBudgetBillIdsForAdmin,
  findBudgetDetailForAdmin,
  findBudgetsForAdmin,
} from "../repositories/budget-repository.ts";

/*
 * 管理画面の当初予算の画面に渡すデータを組み立てる。
 * フォームの欄の初めの値は文字列にする（金額は、県の資料の表と見比べやすいよう、カンマ付き）。
 */

/** 画面に出す行の数（入っている行のあとに、空の行を出しておく）。 */
export const BUDGET_FORM_ROWS = {
  expenditures: { minimum: 18, extra: 3, max: MAX_BUDGET_LINES_PER_SECTION },
  revenues: { minimum: 18, extra: 3, max: MAX_BUDGET_LINES_PER_SECTION },
  projects: { minimum: 8, extra: 5, max: MAX_BUDGET_PROJECTS },
  sources: { minimum: 3, extra: 2, max: MAX_BUDGET_SOURCES },
} as const;

export type AdminBudgetListItem = {
  id: number;
  fiscalYear: number;
  fiscalYearLabel: string;
  stageLabel: string;
  asOfDate: string | null;
  totalLabel: string | null;
  publishStatus: BudgetPublishStatus;
  updatedAt: string;
};

/** 当初予算の一覧（新しい年度から。下書きも）。 */
export async function loadAdminBudgetList(
  db: Database
): Promise<AdminBudgetListItem[]> {
  const budgets = await findBudgetsForAdmin(db);
  return budgets.map((budget) => ({
    id: budget.id,
    fiscalYear: budget.fiscalYear,
    fiscalYearLabel: formatFiscalYear(budget.fiscalYear),
    stageLabel: BUDGET_STAGE_LABELS[budget.stage],
    asOfDate: budget.asOfDate,
    totalLabel:
      budget.totalThousandYen === null
        ? null
        : formatBudgetAmount(budget.totalThousandYen),
    publishStatus: budget.publishStatus,
    updatedAt: budget.updatedAt,
  }));
}

function amountText(value: number | null): string {
  return value === null ? "" : withCommas(value);
}

export type LineFormRow = {
  name: string;
  amountThousandYen: string;
  previousAmountThousandYen: string;
};

export type ProjectFormRow = {
  name: string;
  kind: BudgetProjectKind | "";
  amountThousandYen: string;
  description: string;
};

export type SourceFormRow = { title: string; url: string; checkedOn: string };

/** 入っている行のあとに、空の行を足して、画面に出す数にそろえる。 */
function padRows<T>(
  filled: T[],
  blank: T,
  options: { minimum: number; extra: number; max: number }
): T[] {
  const count = formRowCount(filled.length, options);
  return [
    ...filled,
    ...Array.from({ length: Math.max(0, count - filled.length) }, () => blank),
  ];
}

function toLineRows(lines: BudgetLine[]): LineFormRow[] {
  return lines.map((line) => ({
    name: line.name,
    amountThousandYen: amountText(line.amountThousandYen),
    previousAmountThousandYen: amountText(line.previousAmountThousandYen),
  }));
}

const BLANK_LINE: LineFormRow = {
  name: "",
  amountThousandYen: "",
  previousAmountThousandYen: "",
};

export type BudgetBillOption = {
  id: number;
  sessionName: string;
  numberLabel: string;
  title: string;
  publishStatus: BillPublishStatus;
  linked: boolean;
};

export type AdminBudgetEditData = {
  budget: {
    id: number;
    fiscalYear: number;
    fiscalYearLabel: string;
    publishStatus: BudgetPublishStatus;
    publishedAt: string | null;
    updatedAt: string;
  };
  form: {
    fiscalYear: string;
    stage: BudgetStage;
    asOfDate: string;
    totalThousandYen: string;
    previousTotalThousandYen: string;
    note: string;
    sessionId: string;
    expenditures: LineFormRow[];
    revenues: LineFormRow[];
    projects: ProjectFormRow[];
    sources: SourceFormRow[];
  };
  sessions: { id: number; name: string }[];
  bills: BudgetBillOption[];
  /** 公開できない理由（下書きのとき）。 */
  blockers: string[];
  /** 見てほしいこと（行の合計が総額と合わないなど）。 */
  warnings: string[];
  /** 公開しているときだけ、公開ページのパス。 */
  publicPath: string | null;
};

function sessionOption(session: AssemblySession) {
  return { id: session.id, name: formatAssemblySessionName(session) };
}

/** 当初予算の編集の画面。なければ null。 */
export async function loadAdminBudgetEdit(
  db: Database,
  id: number
): Promise<AdminBudgetEditData | null> {
  const detail = await findBudgetDetailForAdmin(db, id);
  if (!detail) {
    return null;
  }
  const { budget } = detail;
  const linkedBillIds = await findBudgetBillIdsForAdmin(db, budget.id);
  const [candidates, sessions] = await Promise.all([
    findBudgetBillCandidatesForAdmin(db, budget.fiscalYear, linkedBillIds),
    findAssemblySessions(db),
  ]);
  const linked = new Set(linkedBillIds);
  const forCheck = {
    totalThousandYen: budget.totalThousandYen,
    previousTotalThousandYen: budget.previousTotalThousandYen,
    asOfDate: budget.asOfDate,
    expenditures: detail.lines.expenditure,
    revenues: detail.lines.revenue,
    sourceCount: detail.sources.length,
  };
  return {
    budget: {
      id: budget.id,
      fiscalYear: budget.fiscalYear,
      fiscalYearLabel: formatFiscalYear(budget.fiscalYear),
      publishStatus: budget.publishStatus,
      publishedAt: budget.publishedAt,
      updatedAt: budget.updatedAt,
    },
    form: {
      fiscalYear: String(budget.fiscalYear),
      stage: budget.stage,
      asOfDate: budget.asOfDate ?? "",
      totalThousandYen: amountText(budget.totalThousandYen),
      previousTotalThousandYen: amountText(budget.previousTotalThousandYen),
      note: budget.note ?? "",
      sessionId: budget.sessionId === null ? "" : String(budget.sessionId),
      expenditures: padRows(
        toLineRows(detail.lines.expenditure),
        BLANK_LINE,
        BUDGET_FORM_ROWS.expenditures
      ),
      revenues: padRows(
        toLineRows(detail.lines.revenue),
        BLANK_LINE,
        BUDGET_FORM_ROWS.revenues
      ),
      projects: padRows<ProjectFormRow>(
        detail.projects.map((project) => ({
          name: project.name,
          kind: project.kind,
          amountThousandYen: amountText(project.amountThousandYen),
          description: project.description,
        })),
        { name: "", kind: "", amountThousandYen: "", description: "" },
        BUDGET_FORM_ROWS.projects
      ),
      sources: padRows<SourceFormRow>(
        detail.sources.map((source) => ({
          title: source.title,
          url: source.url,
          checkedOn: source.checkedOn,
        })),
        { title: "", url: "", checkedOn: "" },
        BUDGET_FORM_ROWS.sources
      ),
    },
    sessions: sessions.map(sessionOption),
    bills: candidates.map(({ bill, session }) => ({
      id: bill.id,
      sessionName: formatAssemblySessionName(session),
      numberLabel: formatBillNumber({
        series: bill.numberSeries,
        number: bill.number,
      }),
      title: bill.title,
      publishStatus: bill.publishStatus,
      linked: linked.has(bill.id),
    })),
    blockers:
      budget.publishStatus === "draft"
        ? findBudgetPublishBlockers(forCheck)
        : [],
    warnings: findBudgetWarnings(forCheck),
    publicPath:
      budget.publishStatus === "published"
        ? getPublicBudgetPath(budget.fiscalYear)
        : null,
  };
}
