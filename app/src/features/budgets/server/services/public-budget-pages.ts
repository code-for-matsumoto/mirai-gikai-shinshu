import {
  type AssemblySession,
  findAssemblySessionByTerm,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  formatAssemblySessionSlug,
  parseAssemblySessionSlug,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { formatBillSlug } from "#src/features/bills/shared/utils/bill-slug.ts";
import { countPublishedPetitionsBySessionId } from "#src/features/petitions/server/repositories/petition-repository.ts";
import { countPublishedQuestionNotices } from "#src/features/question-notices/server/repositories/question-notice-repository.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  BudgetProjectKind,
  BudgetStage,
} from "../../shared/types/budget-values.ts";
import {
  describeBudgetChange,
  formatBudgetAmount,
  formatBudgetChange,
  formatExactAmount,
  formatThousandYen,
} from "../../shared/utils/budget-amount.ts";
import {
  BUDGET_PROJECT_KIND_LABELS,
  BUDGET_STAGE_LABELS,
  describeBudgetAsOf,
  formatFiscalYear,
  parseFiscalYearSlug,
} from "../../shared/utils/budget-labels.ts";
import {
  type BudgetLineView,
  buildBudgetLineViews,
} from "../../shared/utils/budget-view.ts";
import {
  type Budget,
  findPublishedBudgetBills,
  findPublishedBudgetBySessionId,
  findPublishedBudgetDetail,
  findPublishedBudgets,
} from "../repositories/budget-repository.ts";

/*
 * 公開ページ（当初予算の一覧・年度のページ・トップと会期のページの欄）に渡すデータを組み立てる。
 * 公開している予算だけを読む（findPublished…）。画面に要る値だけを渡し、
 * 管理用の列（公開の状態・id）は渡さない。
 */

/** 年度の見出しと、総額の要点。一覧・トップ・会期のページで使う。 */
export type BudgetSummary = {
  fiscalYear: number;
  /** 「令和8年度」 */
  fiscalYearLabel: string;
  stage: BudgetStage;
  stageLabel: string;
  asOfDate: string;
  /** 総額（まるめたもの。「1兆659億円」）。 */
  totalLabel: string;
  /** 前の年度との増減（「540億円増（5.3%増）」）。比べられなければ null。 */
  changeLabel: string | null;
};

function toSummary(budget: Budget): BudgetSummary {
  const total = budget.totalThousandYen ?? 0;
  return {
    fiscalYear: budget.fiscalYear,
    fiscalYearLabel: formatFiscalYear(budget.fiscalYear),
    stage: budget.stage,
    stageLabel: BUDGET_STAGE_LABELS[budget.stage],
    asOfDate: budget.asOfDate ?? "",
    totalLabel: formatBudgetAmount(total),
    changeLabel: formatBudgetChange(
      describeBudgetChange(total, budget.previousTotalThousandYen)
    ),
  };
}

/** 当初予算の一覧（新しい年度から）。 */
export async function loadBudgetSummaries(
  db: Database
): Promise<BudgetSummary[]> {
  return (await findPublishedBudgets(db)).map(toSummary);
}

/** トップに出す、いちばん新しい年度の当初予算。公開していなければ null。 */
export async function loadLatestBudgetSummary(
  db: Database
): Promise<BudgetSummary | null> {
  const [latest] = await findPublishedBudgets(db);
  return latest ? toSummary(latest) : null;
}

/**
 * 会期のページに出す、その会期に結びつけた当初予算。会期がないか、
 * 結びつけた予算を公開していなければ null。
 */
export async function loadSessionBudgetSummary(
  db: Database,
  sessionSlug: string
): Promise<BudgetSummary | null> {
  const term = parseAssemblySessionSlug(sessionSlug);
  const session = term ? await findAssemblySessionByTerm(db, term) : null;
  if (!session) {
    return null;
  }
  const budget = await findPublishedBudgetBySessionId(db, session.id);
  return budget ? toSummary(budget) : null;
}

export type BudgetProjectView = {
  name: string;
  kind: BudgetProjectKind;
  kindLabel: string;
  /** 金額（まるめたもの）。資料に事業ごとの金額がなければ null。 */
  amountLabel: string | null;
  description: string;
};

export type BudgetBillView = {
  sessionSlug: string;
  sessionName: string;
  billSlug: string;
  numberLabel: string;
  title: string;
};

export type BudgetSessionView = {
  slug: string;
  name: string;
  /** 公開している発言通告の発言者の数（0 なら、発言通告へのリンクを出さない）。 */
  questionNoticeCount: number;
  /** 公開している請願・陳情の件数（0 なら、一覧へのリンクを出さない）。 */
  petitionCount: number;
};

export type BudgetPageData = {
  budget: BudgetSummary & {
    /** いつの時点の数字かの文。 */
    asOfText: string;
    /** 総額の正確な金額（「1兆658億5189万8千円」と「1,065,851,898千円」）。 */
    totalExactLabel: string;
    totalThousandYenLabel: string;
    previousTotalLabel: string | null;
    note: string | null;
    /** このサイトで最後に更新した日（日本時間）。 */
    updatedOn: string | null;
  };
  /** 歳出（金額の多い順）。 */
  expenditures: BudgetLineView[];
  /** 歳入（金額の多い順）。 */
  revenues: BudgetLineView[];
  projects: BudgetProjectView[];
  sources: { title: string; url: string; checkedOn: string }[];
  bills: BudgetBillView[];
  session: BudgetSessionView | null;
};

async function toSessionView(
  db: Database,
  session: AssemblySession | null
): Promise<BudgetSessionView | null> {
  if (!session) {
    return null;
  }
  const [questionNoticeCount, petitionCount] = await Promise.all([
    countPublishedQuestionNotices(db, session.id),
    countPublishedPetitionsBySessionId(db, session.id),
  ]);
  return {
    slug: formatAssemblySessionSlug(session),
    name: formatAssemblySessionName(session),
    questionNoticeCount,
    petitionCount,
  };
}

/** 年度の当初予算のページ。年度が読めないか、公開していなければ null（404 にする）。 */
export async function loadBudgetPage(
  db: Database,
  fiscalYearSlug: string
): Promise<BudgetPageData | null> {
  const fiscalYear = parseFiscalYearSlug(fiscalYearSlug);
  if (fiscalYear === null) {
    return null;
  }
  const detail = await findPublishedBudgetDetail(db, fiscalYear);
  if (!detail) {
    return null;
  }
  const { budget } = detail;
  const total = budget.totalThousandYen ?? 0;
  const [bills, session] = await Promise.all([
    findPublishedBudgetBills(db, budget.id),
    toSessionView(db, detail.session),
  ]);
  return {
    budget: {
      ...toSummary(budget),
      asOfText: describeBudgetAsOf(budget.stage, budget.asOfDate) ?? "",
      totalExactLabel: formatExactAmount(total),
      totalThousandYenLabel: formatThousandYen(total),
      previousTotalLabel:
        budget.previousTotalThousandYen === null
          ? null
          : formatBudgetAmount(budget.previousTotalThousandYen),
      note: budget.note,
      updatedOn: isoTimestampToJapanDate(budget.updatedAt),
    },
    expenditures: buildBudgetLineViews(detail.lines.expenditure, total),
    revenues: buildBudgetLineViews(detail.lines.revenue, total),
    projects: detail.projects.map((project) => ({
      name: project.name,
      kind: project.kind,
      kindLabel: BUDGET_PROJECT_KIND_LABELS[project.kind],
      amountLabel:
        project.amountThousandYen === null
          ? null
          : formatBudgetAmount(project.amountThousandYen),
      description: project.description,
    })),
    sources: detail.sources.map((source) => ({
      title: source.title,
      url: source.url,
      checkedOn: source.checkedOn,
    })),
    bills: bills.map(({ bill, session: billSession }) => ({
      sessionSlug: formatAssemblySessionSlug(billSession),
      sessionName: formatAssemblySessionName(billSession),
      billSlug: formatBillSlug({
        series: bill.numberSeries,
        number: bill.number,
      }),
      numberLabel: formatBillNumber({
        series: bill.numberSeries,
        number: bill.number,
      }),
      title: bill.title,
    })),
    session,
  };
}
