import { assemblySessions, billDeliberationSteps, bills } from "@schema";
import { and, count, desc, eq, isNotNull, sql } from "void/db";
import type { AssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  BILL_NUMBER_SERIES,
  type BillNumberSeries,
  type BillPublishStatus,
} from "../../shared/types/bill-values.ts";
import { compareBillNumbers } from "../../shared/utils/bill-number.ts";
import { compareDeliberationSteps } from "../../shared/utils/deliberation-step-order.ts";

export type Bill = typeof bills.$inferSelect;
/** 議案を作るときの入力。公開の状態は渡さない（作った議案は必ず下書き）。 */
export type NewBill = Omit<
  typeof bills.$inferInsert,
  "id" | "publishStatus" | "createdAt" | "updatedAt"
>;
export type BillDeliberationStepRecord =
  typeof billDeliberationSteps.$inferSelect;
export type NewBillDeliberationStep = Pick<
  typeof billDeliberationSteps.$inferInsert,
  "step" | "occurredOn" | "committeeName" | "result"
>;

/** 議案の詳細。会期と審議の経過（起きた順）を合わせて返す。 */
export type BillDetail = {
  bill: Bill;
  session: AssemblySession;
  steps: BillDeliberationStepRecord[];
};

const isPublished = eq(bills.publishStatus, "published");

/** 番号の区分を、県議会のページと同じ順（compareBillNumbers と同じ）に並べる式。 */
const seriesOrder = sql`case ${bills.numberSeries} ${sql.join(
  BILL_NUMBER_SERIES.map((series, index) => sql`when ${series} then ${index}`),
  sql` `
)} end`;

function sortByNumber(rows: Bill[]): Bill[] {
  return rows.sort((a, b) =>
    compareBillNumbers(
      { series: a.numberSeries, number: a.number },
      { series: b.numberSeries, number: b.number }
    )
  );
}

/**
 * 議案を下書きで作る。同じ会期・番号の区分・連番の議案がすでにあれば、
 * 一意制約で失敗する。
 */
export async function createBill(db: Database, input: NewBill): Promise<Bill> {
  const [created] = await db
    .insert(bills)
    .values({ ...input, publishStatus: "draft" })
    .returning();
  return created;
}

/** 会期・番号の区分・連番で議案を探す（取り込みで重複を避けるため）。下書きも返す。 */
export async function findBillByNumber(
  db: Database,
  key: { sessionId: number; numberSeries: BillNumberSeries; number: number }
): Promise<Bill | null> {
  const [bill] = await db
    .select()
    .from(bills)
    .where(
      and(
        eq(bills.sessionId, key.sessionId),
        eq(bills.numberSeries, key.numberSeries),
        eq(bills.number, key.number)
      )
    );
  return bill ?? null;
}

/** 公開ページ用。会期の議案のうち、公開したものだけを番号の順に返す。 */
export async function findPublishedBillsBySessionId(
  db: Database,
  sessionId: number
): Promise<Bill[]> {
  const rows = await db
    .select()
    .from(bills)
    .where(and(eq(bills.sessionId, sessionId), isPublished));
  return sortByNumber(rows);
}

/** 管理画面用。会期の議案を、下書きも含めて番号の順に返す。 */
export async function findBillsBySessionIdForAdmin(
  db: Database,
  sessionId: number
): Promise<Bill[]> {
  const rows = await db
    .select()
    .from(bills)
    .where(eq(bills.sessionId, sessionId));
  return sortByNumber(rows);
}

async function findBillDetail(
  db: Database,
  billId: number,
  publishedOnly: boolean
): Promise<BillDetail | null> {
  const [row] = await db
    .select({ bill: bills, session: assemblySessions })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      publishedOnly
        ? and(eq(bills.id, billId), isPublished)
        : eq(bills.id, billId)
    );
  if (!row) {
    return null;
  }
  const steps = await db
    .select()
    .from(billDeliberationSteps)
    .where(eq(billDeliberationSteps.billId, billId))
    .orderBy(billDeliberationSteps.id);
  return { ...row, steps: steps.sort(compareDeliberationSteps) };
}

/** 公開ページ用。公開した議案だけを返し、下書きなら null を返す。 */
export async function findPublishedBillDetail(
  db: Database,
  billId: number
): Promise<BillDetail | null> {
  return findBillDetail(db, billId, true);
}

/**
 * 公開ページ用。会期・番号の区分・連番で、公開した議案の詳細を返す。
 * 下書きや、ない議案なら null を返す。
 */
export async function findPublishedBillDetailByNumber(
  db: Database,
  key: { sessionId: number; numberSeries: BillNumberSeries; number: number }
): Promise<BillDetail | null> {
  const [row] = await db
    .select({ id: bills.id })
    .from(bills)
    .where(
      and(
        eq(bills.sessionId, key.sessionId),
        eq(bills.numberSeries, key.numberSeries),
        eq(bills.number, key.number),
        isPublished
      )
    );
  return row ? findBillDetail(db, row.id, true) : null;
}

/** 議案と、その会期。 */
export type BillWithSession = { bill: Bill; session: AssemblySession };

/**
 * 公開ページ用。議決された公開の議案を、議決日の新しい順に返す。
 * 同じ日のものは、番号の順にする。
 */
export async function findRecentlyDecidedPublishedBills(
  db: Database,
  limit: number
): Promise<BillWithSession[]> {
  const rows = await db
    .select({ bill: bills, session: assemblySessions })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(and(isPublished, isNotNull(bills.decidedOn)))
    .orderBy(desc(bills.decidedOn), bills.sessionId, seriesOrder, bills.number)
    .limit(limit);
  return rows;
}

/** 公開ページ用。会期ごとの、公開した議案の件数。議案のない会期は含まない。 */
export async function countPublishedBillsBySession(
  db: Database
): Promise<{ sessionId: number; count: number }[]> {
  return db
    .select({ sessionId: bills.sessionId, count: count() })
    .from(bills)
    .where(isPublished)
    .groupBy(bills.sessionId);
}

/** 管理画面用。下書きの議案も返す。 */
export async function findBillDetailForAdmin(
  db: Database,
  billId: number
): Promise<BillDetail | null> {
  return findBillDetail(db, billId, false);
}

/** 公開の状態を切り替える。 */
export async function updateBillPublishStatus(
  db: Database,
  billId: number,
  publishStatus: BillPublishStatus
): Promise<void> {
  await db
    .update(bills)
    .set({
      publishStatus,
      updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`,
    })
    .where(eq(bills.id, billId));
}

/**
 * 議案の審議の経過を、渡したもので置き換える。
 * 取り込みを何度やり直しても、経過が重複しない。
 */
export async function replaceBillDeliberationSteps(
  db: Database,
  billId: number,
  steps: NewBillDeliberationStep[]
): Promise<void> {
  const deleteSteps = db
    .delete(billDeliberationSteps)
    .where(eq(billDeliberationSteps.billId, billId));
  if (steps.length === 0) {
    await deleteSteps;
    return;
  }
  await db.batch([
    deleteSteps,
    db
      .insert(billDeliberationSteps)
      .values(steps.map((step) => ({ ...step, billId }))),
  ]);
}
