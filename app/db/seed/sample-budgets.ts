import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import type { BudgetProjectKind } from "#src/features/budgets/shared/types/budget-values.ts";
import {
  assemblySessions,
  bills,
  budgetBills,
  budgetLines,
  budgetProjects,
  budgetSources,
  budgets,
} from "../schema.ts";

/**
 * ローカルで当初予算の公開ページ（/budgets/2026）と管理画面を確かめるための、見本の当初予算。
 *
 * **数字はすべて架空のもの**（総額をちょうど1兆円にした見本）。長野県の実際の予算の数字ではない。
 * 分野の名前（教育費など）は、どの県の予算にもある一般的な分け方を使っている。
 * 主な事業の名前と説明も架空のもの（「見本」と付けてある）。出典の URL も架空のもの。
 * 行の合計は総額と合うようにしてある（管理画面の「確かめてほしいこと」が出ないように）。
 */

const FISCAL_YEAR = 2026;
const SAMPLE_SOURCE = "https://example.com/sample/budget-2026.html";

/** [名前, 金額（千円）, 前の年度の金額（千円）] */
type SampleLine = [name: string, amount: number, previous: number];

const EXPENDITURES: SampleLine[] = [
  ["教育費", 231_000_000, 225_000_000],
  ["民生費", 150_000_000, 140_000_000],
  ["公債費", 120_000_000, 125_000_000],
  ["商工費", 110_000_000, 115_000_000],
  ["諸支出金", 100_000_000, 95_000_000],
  ["土木費", 90_000_000, 88_000_000],
  ["衛生費", 60_000_000, 55_000_000],
  ["総務費", 50_000_000, 48_000_000],
  ["農林水産業費", 45_000_000, 44_000_000],
  ["警察費", 30_000_000, 29_000_000],
  ["労働費", 5_000_000, 6_000_000],
  ["環境費", 4_000_000, 3_500_000],
  ["災害復旧費", 3_000_000, 4_000_000],
  ["議会費", 1_500_000, 1_500_000],
  ["予備費", 500_000, 500_000],
];

const REVENUES: SampleLine[] = [
  ["県税", 260_000_000, 250_000_000],
  ["地方交付税", 220_000_000, 215_000_000],
  ["国庫支出金", 150_000_000, 140_000_000],
  ["県債", 110_000_000, 115_000_000],
  ["地方消費税清算金", 90_000_000, 88_000_000],
  ["諸収入", 80_000_000, 79_500_000],
  ["繰入金", 40_000_000, 45_000_000],
  ["地方譲与税", 30_000_000, 29_000_000],
  ["その他", 20_000_000, 18_000_000],
];

const PROJECTS: {
  name: string;
  kind: BudgetProjectKind;
  amount: number | null;
  description: string;
}[] = [
  {
    name: "見本の子育て家庭の支援の事業",
    kind: "new",
    amount: 1_500_000,
    description:
      "架空の事業です。子どもを育てる家庭の負担を軽くするための、見本の説明です。",
  },
  {
    name: "見本の通学路の安全対策の事業",
    kind: "expanded",
    amount: 800_000,
    description:
      "架空の事業です。通学路の歩道や信号を増やす範囲を広げる、という見本の説明です。",
  },
  {
    name: "見本の山の木の手入れの事業",
    kind: "continuing",
    amount: null,
    description:
      "架空の事業です。資料に事業ごとの金額がないときは、金額を出しません。",
  },
];

function sum(lines: SampleLine[], index: 1 | 2): number {
  return lines.reduce((total, line) => total + line[index], 0);
}

/** 見本の当初予算を入れる（公開した状態）。議案は、先に入れた議案の初期データのものを使う。 */
export async function seedSampleBudgets<
  TSchema extends Record<string, unknown>,
>(db: SqliteSeedContext<TSchema>["db"]): Promise<void> {
  const [budget] = await db
    .insert(budgets)
    .values({
      fiscalYear: FISCAL_YEAR,
      stage: "proposed",
      asOfDate: "2026-02-05",
      totalThousandYen: sum(EXPENDITURES, 1),
      previousTotalThousandYen: sum(EXPENDITURES, 2),
      note: "ローカルで画面を確かめるための見本です。数字は架空のもので、長野県の実際の予算ではありません。",
      // 見本の会期（db/seed/sample-bills.ts）に2月定例会がないので、会期は結びつけない。
      sessionId: null,
      publishStatus: "published",
      publishedAt: "2026-02-06T01:00:00Z",
    })
    .returning();

  const lines = [
    ...EXPENDITURES.map((line, position) => ({
      section: "expenditure" as const,
      position,
      line,
    })),
    ...REVENUES.map((line, position) => ({
      section: "revenue" as const,
      position,
      line,
    })),
  ];
  // D1 の1つのクエリに渡せる値は100個まで。10行ずつ入れる。
  for (let index = 0; index < lines.length; index += 10) {
    await db.insert(budgetLines).values(
      lines.slice(index, index + 10).map(({ section, position, line }) => ({
        budgetId: budget.id,
        section,
        position,
        name: line[0],
        amountThousandYen: line[1],
        previousAmountThousandYen: line[2],
      }))
    );
  }
  await db.insert(budgetProjects).values(
    PROJECTS.map((project, position) => ({
      budgetId: budget.id,
      position,
      name: project.name,
      kind: project.kind,
      amountThousandYen: project.amount,
      description: project.description,
    }))
  );
  await db.insert(budgetSources).values({
    budgetId: budget.id,
    position: 0,
    title: "見本の資料（架空）: 当初予算案の概要",
    url: SAMPLE_SOURCE,
    checkedOn: "2026-02-06",
  });

  // 関係する議案の見本: 同じ年度の補正予算（令和8年11月定例会 第1号）。
  const [bill] = await db
    .select({ id: bills.id })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        eq(assemblySessions.kind, "regular"),
        eq(assemblySessions.year, 2026),
        eq(assemblySessions.month, 11),
        eq(bills.numberSeries, "governor"),
        eq(bills.number, 1)
      )
    );
  if (bill) {
    await db
      .insert(budgetBills)
      .values({ budgetId: budget.id, billId: bill.id });
  }
}
