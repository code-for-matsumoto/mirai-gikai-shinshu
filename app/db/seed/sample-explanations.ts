import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import type {
  ExplanationLevel,
  ExplanationOrigin,
  ExplanationSource,
} from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import {
  assemblySessions,
  billExplanationPublishEvents,
  billExplanations,
  bills,
  corrections,
} from "../schema.ts";

/**
 * ローカルで解説の画面を確かめるための、解説と訂正の見本。
 *
 * 文章は、画面の見た目を確かめるために書いたもので、実際の議案の内容とは関係ない
 * （県の文書は写していない。人名も入れていない）。本文の先頭にも、そう書いてある。
 * - 令和8年11月定例会 第1号: 「ふつう」と「くわしく」の両方を公開（AI が下書きした扱い）
 * - 令和8年9月定例会 第14号: 「ふつう」だけを公開（人が書いた扱い）と、訂正の記録1件
 */

const SAMPLE_NOTE =
  "> この文章は、画面を確かめるための見本です。実際の議案の内容とは関係ありません。";

const PUBLISHED_AT = "2026-12-05T01:00:00Z";

type SampleExplanation = {
  year: number;
  month: number;
  number: number;
  level: ExplanationLevel;
  origin: ExplanationOrigin;
  headline: string;
  summary: string;
  body: string;
  sources: ExplanationSource[];
};

const R811_SOURCES: ExplanationSource[] = [
  {
    title: "知事提出議案の一覧（令和8年11月定例会）",
    publisher: "長野県議会事務局",
    url: "https://www.pref.nagano.lg.jp/gikai/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html",
    pageUrl: null,
    checkedOn: "2026-12-10",
  },
];

const SAMPLES: SampleExplanation[] = [
  {
    year: 2026,
    month: 11,
    number: 1,
    level: "standard",
    origin: "ai_draft",
    headline: "【見本】補正予算で、年度の途中に使いみちを足す",
    summary:
      "年度の途中で、県のお金の使いみちを足したり直したりする案です。県議会が認めると、決まった事業にお金を使えるようになります。",
    body: [
      SAMPLE_NOTE,
      "",
      "## 何が変わるか",
      "",
      "県は、1年間のお金の使いみちを、年度の初めに予算として決めています。年度の途中で新しく必要になった事業があると、その分を足す案を出します。これを[補正予算](/glossary#hosei-yosan)といいます。",
      "",
      "## だれに関わるか",
      "",
      "- 事業の対象になる地域や仕事の人",
      "- 県のお金を使う、すべての県民",
      "",
      "## これから",
      "",
      "委員会で話し合ったあと、本会議で採決します。結果が出たら、この解説を書き直します。",
    ].join("\n"),
    sources: R811_SOURCES,
  },
  {
    year: 2026,
    month: 11,
    number: 1,
    level: "detailed",
    origin: "ai_draft",
    headline: "【見本】補正予算で、年度の途中に使いみちを足す",
    summary:
      "年度の途中で、県のお金の使いみちを足したり直したりする案です。ここでは、見本の表と、審議の流れをくわしく書きます。結果が出たら書き直します。",
    body: [
      SAMPLE_NOTE,
      "",
      "## 背景",
      "",
      "県の予算は、年度の初めに決めたあとも、年度の途中で直すことがあります。たとえば、災害の復旧や、国の制度が変わったことに合わせた事業です。",
      "",
      "## 使いみちの見本",
      "",
      "| 分野 | 金額（見本） |",
      "|:--|--:|",
      "| 道路と橋 | 1億2,000万円 |",
      "| 子育て | 3,400万円 |",
      "",
      "金額は、表の見た目を確かめるための見本です。",
      "",
      "## 審議の流れ",
      "",
      "1. 本会議で知事が説明する",
      "2. 委員会で話し合い、採決する",
      "3. 本会議で採決する",
    ].join("\n"),
    sources: R811_SOURCES,
  },
  {
    year: 2026,
    month: 9,
    number: 14,
    level: "standard",
    origin: "human",
    headline: "【見本】前の年度のお金の使い方を確かめる",
    summary:
      "県が前の年度にお金をどう使ったかを、県議会が確かめる議案です。この会期では結論を出さず、次の会期に続けて話し合うことになりました。",
    body: [
      SAMPLE_NOTE,
      "",
      "## 何を決めるか",
      "",
      "県は、年度が終わると、お金を予算のとおりに使ったかをまとめた**[決算](/glossary#kessan)**を出します。県議会は、その中身を確かめて、認めるかどうかを決めます。",
      "",
      "## 結果",
      "",
      "この会期では結論を出さず、[継続審査](/glossary#keizoku-shinsa)になりました。",
    ].join("\n"),
    sources: [
      {
        title: "知事提出議案の一覧（令和8年9月定例会）",
        publisher: "長野県議会事務局",
        url: "https://www.pref.nagano.lg.jp/gikai/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html",
        pageUrl: null,
        checkedOn: "2026-12-10",
      },
    ],
  },
];

async function findBillId<TSchema extends Record<string, unknown>>(
  db: SqliteSeedContext<TSchema>["db"],
  key: { year: number; month: number; number: number }
): Promise<number> {
  const [row] = await db
    .select({ id: bills.id })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        eq(assemblySessions.year, key.year),
        eq(assemblySessions.month, key.month),
        eq(bills.numberSeries, "governor"),
        eq(bills.number, key.number)
      )
    );
  if (!row) {
    throw new Error(`見本の議案がない: ${JSON.stringify(key)}`);
  }
  return row.id;
}

/** 解説と訂正の見本を入れる。seedSampleBills のあとに呼ぶ。 */
export async function seedSampleExplanations<
  TSchema extends Record<string, unknown>,
>(
  db: SqliteSeedContext<TSchema>["db"],
  actor: { id: string; name: string }
): Promise<void> {
  for (const sample of SAMPLES) {
    const billId = await findBillId(db, sample);
    const version = {
      headline: sample.headline,
      summary: sample.summary,
      body: sample.body,
      origin: sample.origin,
      sources: sample.sources,
    };
    const [explanation] = await db
      .insert(billExplanations)
      .values({
        billId,
        level: sample.level,
        ...version,
        publishStatus: "published",
        publishedHeadline: version.headline,
        publishedSummary: version.summary,
        publishedBody: version.body,
        publishedOrigin: version.origin,
        publishedSources: version.sources,
        publishedAt: PUBLISHED_AT,
        firstPublishedAt: PUBLISHED_AT,
      })
      .returning();
    await db.insert(billExplanationPublishEvents).values({
      explanationId: explanation.id,
      action: "published",
      actorUserId: actor.id,
      actorName: actor.name,
      occurredAt: PUBLISHED_AT,
      ...version,
    });
  }

  const correctedBillId = await findBillId(db, {
    year: 2026,
    month: 9,
    number: 14,
  });
  await db.insert(corrections).values({
    correctedOn: "2026-12-08",
    billId: correctedBillId,
    pagePath: "/sessions/2026-09-regular/bills/governor-14",
    pageTitle: "令和７年度長野県一般会計及び特別会計の決算の認定について",
    summary:
      "【見本】議決の結果を「認定」と書いていましたが、正しくは「継続審査」でした。",
    reason: "【見本】画面を確かめるための記録です。",
  });
}
