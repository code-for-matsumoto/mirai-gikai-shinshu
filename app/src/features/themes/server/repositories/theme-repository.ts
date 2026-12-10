import { assemblySessions, billThemes, bills, themes } from "@schema";
import { and, asc, count, desc, eq, inArray, ne, sql } from "void/db";
import type { BillWithSession } from "#src/features/bills/server/repositories/bill-repository.ts";
import { BILL_NUMBER_SERIES } from "#src/features/bills/shared/types/bill-values.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  ThemeCreateValues,
  ThemeEditValues,
} from "../../shared/utils/theme-forms.ts";

/*
 * テーマと、議案へのテーマの付与。
 * テーマそのものは公開している（下書きがない）。テーマのページに出す議案は、
 * 公開ページ用の読み出し（findPublished…）で、公開している議案だけに絞る。
 */

export type Theme = typeof themes.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
/** D1 の1つのクエリに渡せる値は100個まで。ID の一覧は80個ずつに分ける。 */
const IDS_PER_STATEMENT = 80;
const isPublished = eq(bills.publishStatus, "published");

/** 番号の区分を、県議会のページと同じ順に並べる式。 */
const seriesOrder = sql`case ${bills.numberSeries} ${sql.join(
  BILL_NUMBER_SERIES.map((series, index) => sql`when ${series} then ${index}`),
  sql` `
)} end`;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/** テーマを、並び順（同じなら作った順）に返す。 */
export async function findThemes(db: Database): Promise<Theme[]> {
  return db.select().from(themes).orderBy(asc(themes.sortOrder), themes.id);
}

export async function findThemeById(
  db: Database,
  id: number
): Promise<Theme | null> {
  const [theme] = await db.select().from(themes).where(eq(themes.id, id));
  return theme ?? null;
}

export async function findThemeBySlug(
  db: Database,
  slug: string
): Promise<Theme | null> {
  const [theme] = await db.select().from(themes).where(eq(themes.slug, slug));
  return theme ?? null;
}

/** 公開ページ用。テーマごとの、公開している議案の数。0件のテーマは含まない。 */
export async function countPublishedBillsByTheme(
  db: Database
): Promise<Map<number, number>> {
  const rows = await db
    .select({ themeId: billThemes.themeId, count: count() })
    .from(billThemes)
    .innerJoin(bills, eq(billThemes.billId, bills.id))
    .where(isPublished)
    .groupBy(billThemes.themeId);
  return new Map(rows.map((row) => [row.themeId, row.count]));
}

/** 管理画面用。テーマごとの、付いている議案の数（下書きも含む）と、そのうち公開している数。 */
export async function countBillsByThemeForAdmin(
  db: Database
): Promise<Map<number, { total: number; published: number }>> {
  const rows = await db
    .select({
      themeId: billThemes.themeId,
      publishStatus: bills.publishStatus,
      count: count(),
    })
    .from(billThemes)
    .innerJoin(bills, eq(billThemes.billId, bills.id))
    .groupBy(billThemes.themeId, bills.publishStatus);
  const counts = new Map<number, { total: number; published: number }>();
  for (const row of rows) {
    const current = counts.get(row.themeId) ?? { total: 0, published: 0 };
    current.total += row.count;
    if (row.publishStatus === "published") {
      current.published += row.count;
    }
    counts.set(row.themeId, current);
  }
  return counts;
}

export type ThemeWriteResult =
  | { ok: true; theme: Theme }
  | { ok: false; errors: Record<string, string> };

/** 名前と slug が、ほかのテーマと重ならないかを確かめる（重なれば欄ごとの誤りを返す）。 */
async function findConflicts(
  db: Database,
  values: { name: string; slug?: string },
  exceptId?: number
): Promise<Record<string, string>> {
  const others = exceptId === undefined ? undefined : ne(themes.id, exceptId);
  const errors: Record<string, string> = {};
  const [sameName] = await db
    .select({ id: themes.id })
    .from(themes)
    .where(and(eq(themes.name, values.name), others));
  if (sameName) {
    errors.name = "同じ名前のテーマがあります";
  }
  if (values.slug !== undefined) {
    const [sameSlug] = await db
      .select({ id: themes.id })
      .from(themes)
      .where(and(eq(themes.slug, values.slug), others));
    if (sameSlug) {
      errors.slug = "同じ URL のテーマがあります";
    }
  }
  return errors;
}

/** テーマを足す。名前か slug が重なれば、足さずに誤りを返す。 */
export async function createTheme(
  db: Database,
  values: ThemeCreateValues
): Promise<ThemeWriteResult> {
  const errors = await findConflicts(db, values);
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  const [theme] = await db.insert(themes).values(values).returning();
  return { ok: true, theme };
}

/** テーマの名前・説明・並び順を変える（slug は変えない）。名前が重なれば誤りを返す。 */
export async function updateTheme(
  db: Database,
  id: number,
  values: ThemeEditValues
): Promise<ThemeWriteResult | null> {
  const current = await findThemeById(db, id);
  if (!current) {
    return null;
  }
  const errors = await findConflicts(db, { name: values.name }, id);
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  const [theme] = await db
    .update(themes)
    .set({ ...values, updatedAt: NOW })
    .where(eq(themes.id, id))
    .returning();
  return { ok: true, theme };
}

/** テーマが付いている議案の id（下書きも含む）。 */
export async function findBillIdsByThemeId(
  db: Database,
  themeId: number
): Promise<number[]> {
  const rows = await db
    .select({ billId: billThemes.billId })
    .from(billThemes)
    .where(eq(billThemes.themeId, themeId));
  return rows.map((row) => row.billId);
}

/** テーマを消す。議案への付与も一緒に消える（議案そのものは消えない）。消したテーマを返す。 */
export async function deleteTheme(
  db: Database,
  id: number
): Promise<Theme | null> {
  const [deleted] = await db
    .delete(themes)
    .where(eq(themes.id, id))
    .returning();
  return deleted ?? null;
}

/** 議案ごとの、付いているテーマ（並び順）。下書きの議案のものも返すので、公開ページでは公開した議案の id だけを渡す。 */
export async function findThemesByBillIds(
  db: Database,
  billIds: number[]
): Promise<Map<number, Theme[]>> {
  const result = new Map<number, Theme[]>();
  for (const idChunk of chunk([...new Set(billIds)], IDS_PER_STATEMENT)) {
    const rows = await db
      .select({ billId: billThemes.billId, theme: themes })
      .from(billThemes)
      .innerJoin(themes, eq(billThemes.themeId, themes.id))
      .where(inArray(billThemes.billId, idChunk))
      .orderBy(asc(themes.sortOrder), themes.id);
    for (const row of rows) {
      result.set(row.billId, [...(result.get(row.billId) ?? []), row.theme]);
    }
  }
  return result;
}

/** 議案に付いているテーマ（並び順）。 */
export async function findThemesForBill(
  db: Database,
  billId: number
): Promise<Theme[]> {
  return (await findThemesByBillIds(db, [billId])).get(billId) ?? [];
}

/**
 * 議案のテーマを、渡したもので置き換える。ないテーマの id は無視する。
 * 足したテーマと外したテーマを返す（公開ページのキャッシュを消すのに使う）。
 */
export async function replaceBillThemes(
  db: Database,
  billId: number,
  themeIds: number[]
): Promise<{ added: Theme[]; removed: Theme[] }> {
  const [current, all] = await Promise.all([
    findThemesForBill(db, billId),
    findThemes(db),
  ]);
  const wanted = new Set(themeIds);
  const currentIds = new Set(current.map((theme) => theme.id));
  const added = all.filter(
    (theme) => wanted.has(theme.id) && !currentIds.has(theme.id)
  );
  const removed = current.filter((theme) => !wanted.has(theme.id));
  if (added.length > 0) {
    await db
      .insert(billThemes)
      .values(added.map((theme) => ({ billId, themeId: theme.id })))
      .onConflictDoNothing();
  }
  if (removed.length > 0) {
    await db.delete(billThemes).where(
      and(
        eq(billThemes.billId, billId),
        inArray(
          billThemes.themeId,
          removed.map((theme) => theme.id)
        )
      )
    );
  }
  return { added, removed };
}

/**
 * 公開ページ用。テーマが付いた議案のうち、公開しているものだけを、
 * 会期の新しい順（会期の中は番号の順）に返す。
 */
export async function findPublishedBillsByThemeId(
  db: Database,
  themeId: number
): Promise<BillWithSession[]> {
  return db
    .select({ bill: bills, session: assemblySessions })
    .from(billThemes)
    .innerJoin(bills, eq(billThemes.billId, bills.id))
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(and(eq(billThemes.themeId, themeId), isPublished))
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      desc(assemblySessions.id),
      seriesOrder,
      bills.number
    );
}
