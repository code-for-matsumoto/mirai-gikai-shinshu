import {
  assemblySessions,
  billDeliberationSteps,
  billThemes,
  bills,
  themes,
} from "@schema";
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from "void/db";
import type { AssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import type { Database } from "#src/lib/database.ts";
import {
  BILL_NUMBER_SERIES,
  type BillKind,
  type BillNumberSeries,
  type BillPublishStatus,
} from "../../shared/types/bill-values.ts";
import type { BillEditValues } from "../../shared/utils/bill-edit-form.ts";
import type { BillPathSource } from "../../shared/utils/public-bill-paths.ts";
import { compareBillNumbers } from "../../shared/utils/bill-number.ts";
import { compareDeliberationSteps } from "../../shared/utils/deliberation-step-order.ts";

export type Bill = typeof bills.$inferSelect;
/** 議案を作るときの入力。公開の状態は渡さない（作った議案は必ず下書き）。 */
export type NewBill = Omit<
  typeof bills.$inferInsert,
  | "id"
  | "publishStatus"
  | "publishedAt"
  | "resultUpdatedAt"
  | "featuredAt"
  | "createdAt"
  | "updatedAt"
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
const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/**
 * 公開するときの公開した日時。すでに公開している議案は、前の日時のまま
 * （同じ議案をもう一度「公開」しても、更新情報に新しく出さないため）。
 */
const PUBLISHED_AT_ON_PUBLISH = sql`coalesce(${bills.publishedAt}, ${NOW})`;
/** D1 の1つのクエリに渡せる値は100個まで。ID の一覧は80個ずつに分ける。 */
const IDS_PER_STATEMENT = 80;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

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
      // 非公開に戻したら空にする（もう一度公開したときに、その日時で更新情報に出す）。
      publishedAt:
        publishStatus === "published" ? PUBLISHED_AT_ON_PUBLISH : null,
      updatedAt: NOW,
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

/** 管理画面の議案の一覧の絞り込み。指定しない項目では絞らない。 */
export type BillFilterForAdmin = {
  sessionId?: number;
  publishStatus?: BillPublishStatus;
  kind?: BillKind;
  /** true なら、注目の議案に指定したものだけ。 */
  featured?: boolean;
};

/**
 * 管理画面用。議案を、下書きも含めて返す。会期の新しい順、会期の中は番号の順。
 */
export async function findBillsForAdmin(
  db: Database,
  filter: BillFilterForAdmin = {}
): Promise<Bill[]> {
  const rows = await db
    .select({
      bill: bills,
      year: assemblySessions.year,
      month: assemblySessions.month,
    })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        filter.sessionId === undefined
          ? undefined
          : eq(bills.sessionId, filter.sessionId),
        filter.publishStatus === undefined
          ? undefined
          : eq(bills.publishStatus, filter.publishStatus),
        filter.kind === undefined ? undefined : eq(bills.kind, filter.kind),
        filter.featured ? isNotNull(bills.featuredAt) : undefined
      )
    );
  return rows
    .sort(
      (a, b) =>
        b.year - a.year ||
        b.month - a.month ||
        b.bill.sessionId - a.bill.sessionId ||
        compareBillNumbers(
          { series: a.bill.numberSeries, number: a.bill.number },
          { series: b.bill.numberSeries, number: b.bill.number }
        )
    )
    .map((row) => row.bill);
}

/** 会期ごとの、議案の数（公開の状態ごと）。 */
export type BillCountsBySession = Map<
  number,
  { total: number; draft: number; published: number }
>;

export async function countBillsBySession(
  db: Database
): Promise<BillCountsBySession> {
  const rows = await db
    .select({
      sessionId: bills.sessionId,
      publishStatus: bills.publishStatus,
      count: count(),
    })
    .from(bills)
    .groupBy(bills.sessionId, bills.publishStatus);
  const counts: BillCountsBySession = new Map();
  for (const row of rows) {
    const current = counts.get(row.sessionId) ?? {
      total: 0,
      draft: 0,
      published: 0,
    };
    current[row.publishStatus] += row.count;
    current.total += row.count;
    counts.set(row.sessionId, current);
  }
  return counts;
}

/** 管理画面で編集した値で、議案を更新する。 */
export async function updateBillForAdmin(
  db: Database,
  billId: number,
  values: BillEditValues
): Promise<void> {
  await db
    .update(bills)
    .set({
      ...values,
      // 議決日か議決の結果が変わったときだけ、その日時を残す（更新情報の「議決結果」）。
      resultUpdatedAt: sql`case when ${bills.decidedOn} is not ${values.decidedOn} or ${bills.result} is not ${values.result} then ${NOW} else ${bills.resultUpdatedAt} end`,
      updatedAt: NOW,
    })
    .where(eq(bills.id, billId));
}

/** 公開の状態を変えた議案（公開ページのキャッシュを消すのに使う）。 */
export type ChangedBill = Pick<
  Bill,
  "id" | "sessionId" | "numberSeries" | "number" | "title"
>;

const changedBillColumns = {
  id: bills.id,
  sessionId: bills.sessionId,
  numberSeries: bills.numberSeries,
  number: bills.number,
  // 操作の記録に、どの議案かを残すため。
  title: bills.title,
};

/**
 * 選んだ議案のうち、下書きのものをまとめて公開する。公開した議案を返す
 * （すでに公開していた議案は含まない）。
 */
export async function publishBills(
  db: Database,
  billIds: number[]
): Promise<ChangedBill[]> {
  const changed: ChangedBill[] = [];
  for (const idChunk of chunk([...new Set(billIds)], IDS_PER_STATEMENT)) {
    changed.push(
      ...(await db
        .update(bills)
        .set({
          publishStatus: "published",
          publishedAt: NOW,
          updatedAt: NOW,
        })
        .where(
          and(inArray(bills.id, idChunk), eq(bills.publishStatus, "draft"))
        )
        .returning(changedBillColumns))
    );
  }
  return changed;
}

/** 会期の下書きの議案を、すべて公開する。公開した議案を返す。 */
export async function publishDraftBillsInSession(
  db: Database,
  sessionId: number
): Promise<ChangedBill[]> {
  return db
    .update(bills)
    .set({ publishStatus: "published", publishedAt: NOW, updatedAt: NOW })
    .where(
      and(eq(bills.sessionId, sessionId), eq(bills.publishStatus, "draft"))
    )
    .returning(changedBillColumns);
}

/**
 * 公開ページのキャッシュを消すのに使う、議案と会期の値。下書きの議案も返す
 * （非公開にした議案のページも消すため）。
 */
export async function findBillPathSources(
  db: Database,
  billIds: number[]
): Promise<BillPathSource[]> {
  const sources: BillPathSource[] = [];
  for (const idChunk of chunk([...new Set(billIds)], IDS_PER_STATEMENT)) {
    sources.push(
      ...(await db
        .select({
          bill: {
            id: bills.id,
            numberSeries: bills.numberSeries,
            number: bills.number,
          },
          session: {
            id: assemblySessions.id,
            kind: assemblySessions.kind,
            year: assemblySessions.year,
            month: assemblySessions.month,
          },
        })
        .from(bills)
        .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
        .where(inArray(bills.id, idChunk)))
    );
    // 付いているテーマ（テーマの一覧とテーマのページも消すため）。
    const themeRows = await db
      .select({ billId: billThemes.billId, slug: themes.slug })
      .from(billThemes)
      .innerJoin(themes, eq(billThemes.themeId, themes.id))
      .where(inArray(billThemes.billId, idChunk));
    for (const source of sources) {
      const slugs = themeRows
        .filter((row) => row.billId === source.bill.id)
        .map((row) => row.slug);
      if (slugs.length > 0) {
        source.themeSlugs = slugs;
      }
    }
  }
  return sources;
}

/**
 * 注目の議案に指定する・外す。状態が変わったときだけ true を返す
 * （指定済みの議案をもう一度指定しても、指定した日時は変えない）。
 */
export async function setBillFeatured(
  db: Database,
  billId: number,
  featured: boolean
): Promise<boolean> {
  const changed = await db
    .update(bills)
    .set({ featuredAt: featured ? NOW : null })
    .where(
      and(
        eq(bills.id, billId),
        featured ? isNull(bills.featuredAt) : isNotNull(bills.featuredAt)
      )
    )
    .returning({ id: bills.id });
  return changed.length > 0;
}

/**
 * 公開ページ用。注目の議案のうち、公開しているものを、新しく指定した順に返す。
 * 下書きのまま指定した議案は、公開するまで出さない。
 */
export async function findFeaturedPublishedBills(
  db: Database,
  limit: number
): Promise<BillWithSession[]> {
  return db
    .select({ bill: bills, session: assemblySessions })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(and(isPublished, isNotNull(bills.featuredAt)))
    .orderBy(desc(bills.featuredAt), desc(bills.id))
    .limit(limit);
}

/** 管理画面用。注目の議案を、下書きも含めて、新しく指定した順に返す。 */
export async function findFeaturedBillsForAdmin(
  db: Database
): Promise<BillWithSession[]> {
  return db
    .select({ bill: bills, session: assemblySessions })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(isNotNull(bills.featuredAt))
    .orderBy(desc(bills.featuredAt), desc(bills.id));
}
