import { and, eq, sql } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import { parseBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { assemblySessions, billThemes, bills, themes } from "../schema.ts";

/**
 * ローカルで、テーマのページ・トップの「テーマから探す」と「注目の議案」を確かめるための見本。
 * テーマ（themes）そのものは、マイグレーションで入っている最初のテーマを使う。
 * 議案（db/seed/sample-bills.ts）への付け方は、件名から見本として決めたもの
 * （運営者の判断ではない）。seedSampleBills のあとに呼ぶ。
 *
 * - 注目の議案: 令和8年11月定例会の 第1号・第11号・議第5号（公開）と、報第8号（下書き。トップに出ない）
 * - 下書きの議案（11月 報第8号）にもテーマを付ける（テーマのページに出ないことを確かめるため）
 */

type SampleAssignment = {
  month: number;
  /** 「第1号」「議第5号」「委第1号」「報第8号」 */
  number: string;
  themes: string[];
  featured?: boolean;
};

const SAMPLES: SampleAssignment[] = [
  // 令和8年11月定例会
  { month: 11, number: "第1号", themes: ["tax-finance"], featured: true },
  {
    month: 11,
    number: "第11号",
    themes: ["childcare", "education"],
    featured: true,
  },
  { month: 11, number: "第18号", themes: ["childcare"] },
  { month: 11, number: "第24号", themes: ["transportation"] },
  { month: 11, number: "報第8号", themes: ["education"], featured: true },
  {
    month: 11,
    number: "議第2号",
    themes: ["transportation", "disaster-prevention"],
  },
  { month: 11, number: "議第3号", themes: ["industry"] },
  {
    month: 11,
    number: "議第5号",
    themes: ["childcare", "health-welfare"],
    featured: true,
  },
  // 令和8年9月定例会
  { month: 9, number: "第1号", themes: ["tax-finance"] },
  { month: 9, number: "第3号", themes: ["tax-finance"] },
  { month: 9, number: "第5号", themes: ["environment"] },
  {
    month: 9,
    number: "第9号",
    themes: ["transportation", "disaster-prevention"],
  },
  { month: 9, number: "第14号", themes: ["tax-finance"] },
  { month: 9, number: "議第1号", themes: ["education"] },
  { month: 9, number: "議第4号", themes: ["tax-finance", "industry"] },
  { month: 9, number: "委第1号", themes: ["childcare", "tax-finance"] },
  { month: 9, number: "委第2号", themes: ["industry"] },
  // 令和8年6月定例会
  { month: 6, number: "第1号", themes: ["tax-finance"] },
  { month: 6, number: "第5号", themes: ["childcare"] },
  { month: 6, number: "第9号", themes: ["transportation"] },
  { month: 6, number: "第28号", themes: ["education"] },
  { month: 6, number: "報第3号", themes: ["tax-finance"] },
  { month: 6, number: "議第7号", themes: ["education"] },
];

/** 見本のテーマと注目の議案を入れる。 */
export async function seedSampleThemes<TSchema extends Record<string, unknown>>(
  db: SqliteSeedContext<TSchema>["db"]
): Promise<void> {
  const themeIds = new Map(
    (await db.select({ id: themes.id, slug: themes.slug }).from(themes)).map(
      (row) => [row.slug, row.id]
    )
  );
  // 注目の順（新しく指定した順）が決まるよう、1分ずつずらす。
  let featuredMinute = 0;
  for (const sample of SAMPLES) {
    const parsed = parseBillNumber(sample.number);
    if (!parsed) {
      throw new Error(`番号を読めない: ${sample.number}`);
    }
    const [bill] = await db
      .select({ id: bills.id })
      .from(bills)
      .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
      .where(
        and(
          eq(assemblySessions.year, 2026),
          eq(assemblySessions.month, sample.month),
          eq(bills.numberSeries, parsed.series),
          eq(bills.number, parsed.number)
        )
      );
    if (!bill) {
      throw new Error(`見本の議案がない: ${sample.month}月 ${sample.number}`);
    }
    await db.insert(billThemes).values(
      sample.themes.map((slug) => {
        const themeId = themeIds.get(slug);
        if (themeId === undefined) {
          throw new Error(`見本のテーマがない: ${slug}`);
        }
        return { billId: bill.id, themeId };
      })
    );
    if (sample.featured) {
      featuredMinute += 1;
      await db
        .update(bills)
        .set({
          featuredAt: sql`strftime('%Y-%m-%dT%H:%M:%SZ', '2026-12-09T01:00:00Z', ${`+${featuredMinute} minutes`})`,
        })
        .where(eq(bills.id, bill.id));
    }
  }
}
