import {
  assemblySessions,
  bills,
  budgetBills,
  budgetLines,
  budgetProjects,
  budgetSources,
  budgets,
} from "@schema";
import {
  and,
  asc,
  type BatchItem,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from "void/db";
import type { AssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Bill } from "#src/features/bills/server/repositories/bill-repository.ts";
import { compareBillNumbers } from "#src/features/bills/shared/utils/bill-number.ts";
import type { Database } from "#src/lib/database.ts";
import type { BudgetLineSection } from "../../shared/types/budget-values.ts";
import type { BudgetContentValues } from "../../shared/utils/budget-form.ts";

/*
 * 当初予算（#37）。年度ごとの予算と、金額の行・主な事業・出典・関係する議案。
 *
 * - 公開ページ用（findPublished…）は、公開している予算だけを返す。関係する議案も、
 *   公開している議案だけを返す
 * - 管理画面用（…ForAdmin）は、下書きも返す
 * - 保存は、行をすべて消してから入れ直す（1回の db.batch）
 */

export type Budget = typeof budgets.$inferSelect;
export type BudgetLine = typeof budgetLines.$inferSelect;
export type BudgetProject = typeof budgetProjects.$inferSelect;
export type BudgetSource = typeof budgetSources.$inferSelect;
export type BillWithSession = { bill: Bill; session: AssemblySession };

/** 予算と、その中身（行は入れた順）。 */
export type BudgetDetail = {
  budget: Budget;
  lines: Record<BudgetLineSection, BudgetLine[]>;
  projects: BudgetProject[];
  sources: BudgetSource[];
  /** 当初予算案を審議する会期。結びつけていなければ null。 */
  session: AssemblySession | null;
};

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/** D1 の1つのクエリに渡せる値は100個まで。行の挿入は10行ずつ（1行6個まで）に分ける。 */
const ROWS_PER_INSERT = 10;
const IDS_PER_STATEMENT = 80;
const isPublished = eq(budgets.publishStatus, "published");

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

const FISCAL_YEAR_TAKEN = "この年度の当初予算は、もうあります";

export type CreateBudgetResult =
  | { ok: true; budget: Budget }
  | { ok: false; errors: { fiscalYear: string } };

/** 年度を足す（下書き）。同じ年度がもうあれば、欄の誤りを返す。 */
export async function createBudget(
  db: Database,
  fiscalYear: number
): Promise<CreateBudgetResult> {
  const [created] = await db
    .insert(budgets)
    .values({ fiscalYear })
    .onConflictDoNothing({ target: budgets.fiscalYear })
    .returning();
  if (!created) {
    return { ok: false, errors: { fiscalYear: FISCAL_YEAR_TAKEN } };
  }
  return { ok: true, budget: created };
}

/** 管理画面用。すべての年度の予算を、新しい年度から返す（下書きも）。 */
export async function findBudgetsForAdmin(db: Database): Promise<Budget[]> {
  return db.select().from(budgets).orderBy(desc(budgets.fiscalYear));
}

async function loadDetail(db: Database, budget: Budget): Promise<BudgetDetail> {
  const [lines, projects, sources, session] = await Promise.all([
    db
      .select()
      .from(budgetLines)
      .where(eq(budgetLines.budgetId, budget.id))
      .orderBy(asc(budgetLines.position)),
    db
      .select()
      .from(budgetProjects)
      .where(eq(budgetProjects.budgetId, budget.id))
      .orderBy(asc(budgetProjects.position)),
    db
      .select()
      .from(budgetSources)
      .where(eq(budgetSources.budgetId, budget.id))
      .orderBy(asc(budgetSources.position)),
    budget.sessionId === null
      ? Promise.resolve(null)
      : db
          .select()
          .from(assemblySessions)
          .where(eq(assemblySessions.id, budget.sessionId))
          .then(([row]) => row ?? null),
  ]);
  return {
    budget,
    lines: {
      expenditure: lines.filter((line) => line.section === "expenditure"),
      revenue: lines.filter((line) => line.section === "revenue"),
    },
    projects,
    sources,
    session,
  };
}

/** 管理画面用。予算と中身（下書きも）。なければ null。 */
export async function findBudgetDetailForAdmin(
  db: Database,
  id: number
): Promise<BudgetDetail | null> {
  const [budget] = await db.select().from(budgets).where(eq(budgets.id, id));
  return budget ? loadDetail(db, budget) : null;
}

/** 予算に結びつけた議案の id（下書きの議案も）。 */
export async function findBudgetBillIdsForAdmin(
  db: Database,
  budgetId: number
): Promise<number[]> {
  const rows = await db
    .select({ billId: budgetBills.billId })
    .from(budgetBills)
    .where(eq(budgetBills.budgetId, budgetId));
  return rows.map((row) => row.billId);
}

function sortBillsWithSession(rows: BillWithSession[]): BillWithSession[] {
  return rows.sort(
    (a, b) =>
      a.session.year - b.session.year ||
      a.session.month - b.session.month ||
      a.session.id - b.session.id ||
      compareBillNumbers(
        { series: a.bill.numberSeries, number: a.bill.number },
        { series: b.bill.numberSeries, number: b.bill.number }
      )
  );
}

/**
 * 管理画面用。予算に結びつけられる議案の候補。その年度の予算を審議する会期
 * （年度の年の会期と、次の年の1〜3月の会期。2月定例会の補正予算を含める）の、
 * 種類が「予算」の議案（下書きも）と、すでに結びつけている議案。
 */
export async function findBudgetBillCandidatesForAdmin(
  db: Database,
  fiscalYear: number,
  linkedBillIds: number[]
): Promise<BillWithSession[]> {
  const inFiscalYear = or(
    eq(assemblySessions.year, fiscalYear),
    and(
      eq(assemblySessions.year, fiscalYear + 1),
      sql`${assemblySessions.month} <= 3`
    )
  );
  const select = () =>
    db
      .select({ bill: bills, session: assemblySessions })
      .from(bills)
      .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id));
  const rows = await select().where(
    and(eq(bills.kind, "budget"), inFiscalYear)
  );
  const byId = new Map(rows.map((row) => [row.bill.id, row]));
  for (const part of chunk(linkedBillIds, IDS_PER_STATEMENT)) {
    for (const row of await select().where(inArray(bills.id, part))) {
      byId.set(row.bill.id, row);
    }
  }
  return sortBillsWithSession([...byId.values()]);
}

export type SaveBudgetResult =
  | { ok: true; budget: Budget }
  | { ok: false; errors: Record<string, string> };

/**
 * 予算の中身を保存する。行（歳出・歳入・主な事業・出典）と関係する議案は、渡したもので置き換える。
 * fiscalYear を渡すと年度も変える（下書きのときだけ。公開しているものは変えない）。
 * 結びつける議案は、DB にあるものだけにする。
 */
export async function saveBudgetContent(
  db: Database,
  id: number,
  values: { fiscalYear: number | null; content: BudgetContentValues }
): Promise<SaveBudgetResult | null> {
  const [current] = await db.select().from(budgets).where(eq(budgets.id, id));
  if (!current) {
    return null;
  }
  const fiscalYear =
    current.publishStatus === "draft" && values.fiscalYear !== null
      ? values.fiscalYear
      : current.fiscalYear;
  if (fiscalYear !== current.fiscalYear) {
    const [taken] = await db
      .select({ id: budgets.id })
      .from(budgets)
      .where(and(eq(budgets.fiscalYear, fiscalYear), ne(budgets.id, id)));
    if (taken) {
      return { ok: false, errors: { fiscalYear: FISCAL_YEAR_TAKEN } };
    }
  }
  const { content } = values;
  const billIds = await findExistingBillIds(db, content.billIds);

  const lineRows = (["expenditure", "revenue"] as const).flatMap((section) =>
    content.lines[section].map((line, position) => ({
      budgetId: id,
      section,
      position,
      ...line,
    }))
  );
  const projectRows = content.projects.map((project, position) => ({
    budgetId: id,
    position,
    ...project,
  }));
  const sourceRows = content.sources.map((source, position) => ({
    budgetId: id,
    position,
    ...source,
  }));

  const statements: BatchItem<"sqlite">[] = [
    db
      .update(budgets)
      .set({
        fiscalYear,
        stage: content.stage,
        asOfDate: content.asOfDate,
        totalThousandYen: content.totalThousandYen,
        previousTotalThousandYen: content.previousTotalThousandYen,
        note: content.note,
        sessionId: content.sessionId,
        updatedAt: NOW,
      })
      .where(eq(budgets.id, id)),
    db.delete(budgetLines).where(eq(budgetLines.budgetId, id)),
    db.delete(budgetProjects).where(eq(budgetProjects.budgetId, id)),
    db.delete(budgetSources).where(eq(budgetSources.budgetId, id)),
    db.delete(budgetBills).where(eq(budgetBills.budgetId, id)),
    ...chunk(lineRows, ROWS_PER_INSERT).map((part) =>
      db.insert(budgetLines).values(part)
    ),
    ...chunk(projectRows, ROWS_PER_INSERT).map((part) =>
      db.insert(budgetProjects).values(part)
    ),
    ...chunk(sourceRows, ROWS_PER_INSERT).map((part) =>
      db.insert(budgetSources).values(part)
    ),
    ...chunk(billIds, 40).map((part) =>
      db
        .insert(budgetBills)
        .values(part.map((billId) => ({ budgetId: id, billId })))
    ),
  ];
  const [first, ...rest] = statements;
  await db.batch([first, ...rest]);
  const [saved] = await db.select().from(budgets).where(eq(budgets.id, id));
  return { ok: true, budget: saved };
}

async function findExistingBillIds(
  db: Database,
  billIds: number[]
): Promise<number[]> {
  const found: number[] = [];
  for (const part of chunk(billIds, IDS_PER_STATEMENT)) {
    const rows = await db
      .select({ id: bills.id })
      .from(bills)
      .where(inArray(bills.id, part));
    found.push(...rows.map((row) => row.id));
  }
  const existing = new Set(found);
  return billIds.filter((billId) => existing.has(billId));
}

/**
 * 公開する。下書きで、総額と時点が入っているときだけ変える
 * （CHECK 制約でも縛っている）。変えたら true。
 */
export async function publishBudget(
  db: Database,
  id: number
): Promise<boolean> {
  const rows = await db
    .update(budgets)
    .set({ publishStatus: "published", publishedAt: NOW, updatedAt: NOW })
    .where(
      and(
        eq(budgets.id, id),
        eq(budgets.publishStatus, "draft"),
        isNotNull(budgets.totalThousandYen),
        isNotNull(budgets.asOfDate)
      )
    )
    .returning({ id: budgets.id });
  return rows.length > 0;
}

/** 非公開（下書き）に戻す。公開していたときだけ変える。変えたら true。 */
export async function unpublishBudget(
  db: Database,
  id: number
): Promise<boolean> {
  const rows = await db
    .update(budgets)
    .set({ publishStatus: "draft", publishedAt: null, updatedAt: NOW })
    .where(and(eq(budgets.id, id), isPublished))
    .returning({ id: budgets.id });
  return rows.length > 0;
}

/** 公開ページ用。公開している予算を、新しい年度から返す。 */
export async function findPublishedBudgets(db: Database): Promise<Budget[]> {
  return db
    .select()
    .from(budgets)
    .where(isPublished)
    .orderBy(desc(budgets.fiscalYear));
}

/** 公開ページ用。年度の予算と中身。公開していなければ null。 */
export async function findPublishedBudgetDetail(
  db: Database,
  fiscalYear: number
): Promise<BudgetDetail | null> {
  const [budget] = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.fiscalYear, fiscalYear), isPublished));
  return budget ? loadDetail(db, budget) : null;
}

/** 公開ページ用。予算に結びつけた議案のうち、公開している議案だけ（会期・番号の順）。 */
export async function findPublishedBudgetBills(
  db: Database,
  budgetId: number
): Promise<BillWithSession[]> {
  const rows = await db
    .select({ bill: bills, session: assemblySessions })
    .from(budgetBills)
    .innerJoin(bills, eq(budgetBills.billId, bills.id))
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        eq(budgetBills.budgetId, budgetId),
        eq(bills.publishStatus, "published")
      )
    );
  return sortBillsWithSession(rows);
}

/** 公開ページ用。会期に結びつけた、公開している予算。なければ null。 */
export async function findPublishedBudgetBySessionId(
  db: Database,
  sessionId: number
): Promise<Budget | null> {
  const [budget] = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.sessionId, sessionId), isPublished))
    .orderBy(desc(budgets.fiscalYear))
    .limit(1);
  return budget ?? null;
}
