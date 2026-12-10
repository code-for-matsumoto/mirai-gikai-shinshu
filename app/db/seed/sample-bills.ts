import type {
  BillKind,
  BillPublishStatus,
  BillResult,
} from "#src/features/bills/shared/types/bill-values.ts";
import { parseBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { BILL_SUBMITTER_BY_SERIES } from "#src/features/bills/shared/types/bill-values.ts";
import type { SqliteSeedContext } from "void/seed";
import { assemblySessions, billDeliberationSteps, bills } from "../schema.ts";

/**
 * ローカルで公開ページを確かめるための、会期と議案の初期データ。
 *
 * 令和8年6月・9月・11月の定例会について、県議会サイトの次のページ
 * （2026-12-10 に取得したもの）から、番号・件名・上程日・議決日・議決の結果・
 * 提出した委員会と、会期の日程（開会日・閉会日）を写した。
 * 回次は会議録のページから（11月定例会は会議録がまだないので空）。
 * - 会期のページ: /gikai/chosa/teireikai/houkoku/r8MM/index.html
 * - 会期日程: /gikai/giji/teireikai/houkoku/r08MM/kaiki08MM.html
 * - 知事提出議案・議員提出議案・委員会提出議案の一覧
 *
 * 種類（予算・条例など）は、県が公表していないので件名から判断した。
 * 委員会への付託と委員会での採決は、一覧のページに載っていないので入れていない。
 * 議案は各定例会から十数件を選んだ（全件ではない）。下書きの議案を2件入れてある。
 * 請願・陳情は、架空のものを db/seed/sample-petitions.ts で入れる（県議会サイトから写さない）。
 */

const SITE = "https://www.pref.nagano.lg.jp/gikai";

type SampleBill = {
  /** 「第1号」「報第3号」「議第2号」「委第1号」 */
  number: string;
  title: string;
  kind: BillKind;
  introducedOn?: string;
  decidedOn?: string;
  result?: BillResult;
  submittingCommittee?: string;
  sourceUrl: string;
  publishStatus?: BillPublishStatus;
};

type SampleSession = {
  year: number;
  month: number;
  sessionNumber: number | null;
  openedOn: string;
  closedOn: string;
  sourceUrl: string;
  bills: SampleBill[];
};

function governorBills(
  sourceUrl: string,
  dates: { introducedOn: string; decidedOn?: string; result?: BillResult },
  items: [number: string, title: string, kind: BillKind][]
): SampleBill[] {
  return items.map(([number, title, kind]) => ({
    number,
    title,
    kind,
    sourceUrl,
    ...dates,
  }));
}

const R811_GOVERNOR = `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`;
const R811_MEMBER = `${SITE}/chosa/teireikai/houkoku/r811/giin.html`;
const R809_GOVERNOR = `${SITE}/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html`;
const R809_MEMBER = `${SITE}/chosa/teireikai/houkoku/r809/giin.html`;
const R809_COMMITTEE = `${SITE}/chosa/teireikai/houkoku/r809/iinkai.html`;
const R806_GOVERNOR = `${SITE}/giji/teireikai/houkoku/r0806/tijiteisyutsugian0806.html`;
const R806_MEMBER = `${SITE}/chosa/teireikai/houkoku/r806/giin.html`;

/** 令和8年11月定例会。2026-12-10 時点では会期中で、知事提出議案の多くは採決前。 */
const NOVEMBER: SampleSession = {
  year: 2026,
  month: 11,
  sessionNumber: null,
  openedOn: "2026-11-26",
  closedOn: "2026-12-11",
  sourceUrl: `${SITE}/chosa/teireikai/houkoku/r811/index.html`,
  bills: [
    ...governorBills(R811_GOVERNOR, { introducedOn: "2026-11-26" }, [
      ["第1号", "令和８年度長野県一般会計補正予算（第３号）案", "budget"],
      [
        "第2号",
        "令和８年度長野県県営林経営費特別会計補正予算（第１号）案",
        "budget",
      ],
      [
        "第7号",
        "一般職の職員の給与に関する条例の一部を改正する条例案",
        "ordinance",
      ],
      [
        "第8号",
        "長野県警察の組織に関する条例の一部を改正する条例案",
        "ordinance",
      ],
      [
        "第11号",
        "幼保連携型認定こども園以外の認定こども園の認定の要件に関する条例等の一部を改正する条例案",
        "ordinance",
      ],
      ["第17号", "当せん金付証票の発売額について", "case"],
      [
        "第18号",
        "一時保護及び入所措置事務に対する損害賠償請求事件に係る和解について",
        "case",
      ],
      ["第19号", "指定管理者の指定について", "case"],
      [
        "第24号",
        "一般国道158号道路改築工事（狸平）請負契約の締結について",
        "case",
      ],
      ["報第1号", "交通事故に係る損害賠償の専決処分報告", "report"],
      ["報第6号", "訴えの提起の専決処分報告", "report"],
    ]),
    {
      number: "報第8号",
      title: "総合教育センター敷地内の事故に係る損害賠償の専決処分報告",
      kind: "report",
      introducedOn: "2026-11-26",
      sourceUrl: R811_GOVERNOR,
      // 下書き。公開ページに出ないことを確かめるために使う（e2e）。
      publishStatus: "draft",
    },
    ...governorBills(
      R811_GOVERNOR,
      {
        introducedOn: "2026-12-01",
        decidedOn: "2026-12-04",
        result: "consented",
      },
      [
        [
          "第35号",
          "収用委員会委員及び収用委員会予備委員の選任について",
          "personnel",
        ],
      ]
    ),
    ...[
      [
        "議第1号",
        "地方公共団体における情報セキュリティ対策への支援強化を求める意見書（案）",
      ],
      [
        "議第2号",
        "国土強靱化等に資する道路整備の更なる推進を求める意見書（案）",
      ],
      [
        "議第3号",
        "農業の共同利用施設の再編集約・合理化に対する支援の一層の強化を求める意見書（案）",
      ],
      [
        "議第5号",
        "障がいのある子どもを育てる家庭の経済的負担軽減を求める意見書（案）",
      ],
    ].map(
      ([number, title]): SampleBill => ({
        number,
        title,
        kind: "opinion",
        decidedOn: "2026-12-04",
        result: "passed_as_is",
        sourceUrl: R811_MEMBER,
      })
    ),
  ],
};

/** 令和8年9月定例会（第445回）。決算の認定は継続審査になった。 */
const SEPTEMBER: SampleSession = {
  year: 2026,
  month: 9,
  sessionNumber: 445,
  openedOn: "2026-09-24",
  closedOn: "2026-10-14",
  sourceUrl: `${SITE}/chosa/teireikai/houkoku/r809/index.html`,
  bills: [
    ...governorBills(
      R809_GOVERNOR,
      { introducedOn: "2026-09-24", decidedOn: "2026-10-14", result: "passed" },
      [
        ["第1号", "令和８年度長野県一般会計補正予算（第２号）案", "budget"],
        ["第3号", "長野県県税条例の一部を改正する条例案", "ordinance"],
        ["第4号", "長野県収入証紙条例を廃止する等の条例案", "ordinance"],
        ["第5号", "長野県景観条例の一部を改正する条例案", "ordinance"],
        ["第7号", "権利の放棄について", "case"],
        ["第9号", "ロータリ除雪車の購入について", "case"],
      ]
    ),
    {
      number: "第13号",
      title: "「都市計画事業施行に伴う市町村の負担について」の変更について",
      kind: "case",
      introducedOn: "2026-09-24",
      decidedOn: "2026-10-14",
      result: "passed",
      sourceUrl: R809_GOVERNOR,
      // 下書き。
      publishStatus: "draft",
    },
    ...governorBills(
      R809_GOVERNOR,
      {
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "continued",
      },
      [
        [
          "第14号",
          "令和７年度長野県一般会計及び特別会計の決算の認定について",
          "accounts",
        ],
        [
          "第15号",
          "令和７年度長野県企業特別会計剰余金の処分及び決算の認定について",
          "accounts",
        ],
      ]
    ),
    ...governorBills(
      R809_GOVERNOR,
      {
        introducedOn: "2026-09-29",
        decidedOn: "2026-10-06",
        result: "consented",
      },
      [["第16号", "公安委員会委員の選任について", "personnel"]]
    ),
    ...governorBills(R809_GOVERNOR, { introducedOn: "2026-09-24" }, [
      ["報第1号", "交通事故に係る損害賠償の専決処分報告", "report"],
      ["報第11号", "学校行事中の事故に係る損害賠償の専決処分報告", "report"],
    ]),
    ...[
      ["議第1号", "生成AIに対応した情報教育環境の整備推進を求める意見書（案）"],
      ["議第4号", "軽油引取税の課税免除措置の継続を求める意見書（案）"],
      [
        "議第15号",
        "殺傷・破壊能力のある武器の輸出原則等の再度見直しを求める意見書（案）",
      ],
    ].map(
      ([number, title]): SampleBill => ({
        number,
        title,
        kind: "opinion",
        decidedOn: "2026-10-06",
        result: "passed_as_is",
        sourceUrl: R809_MEMBER,
      })
    ),
    {
      number: "委第1号",
      title: "人口減少対策に係る財政支援の充実・強化を求める意見書（案）",
      kind: "opinion",
      submittingCommittee: "少子化・人口減少対策調査特別委員会",
      decidedOn: "2026-10-06",
      result: "passed_as_is",
      sourceUrl: R809_COMMITTEE,
    },
    {
      number: "委第2号",
      title: "就農準備資金等に係る年齢要件の引上げを求める意見書（案）",
      kind: "opinion",
      submittingCommittee: "農政林務委員会",
      decidedOn: "2026-10-14",
      result: "passed_as_is",
      sourceUrl: R809_COMMITTEE,
    },
  ],
};

/** 令和8年6月定例会（第444回）。専決処分の報告のうち3件は承認を求めるもの。 */
const JUNE: SampleSession = {
  year: 2026,
  month: 6,
  sessionNumber: 444,
  openedOn: "2026-06-18",
  closedOn: "2026-07-03",
  sourceUrl: `${SITE}/chosa/teireikai/houkoku/r806/index.html`,
  bills: [
    ...governorBills(
      R806_GOVERNOR,
      { introducedOn: "2026-06-18", decidedOn: "2026-07-03", result: "passed" },
      [
        ["第1号", "令和８年度長野県一般会計補正予算（第１号）案", "budget"],
        [
          "第2号",
          "一般職の職員の給与に関する条例の一部を改正する条例案",
          "ordinance",
        ],
        ["第4号", "長野県人権尊重の社会づくり条例案", "ordinance"],
        ["第5号", "一時保護委託者の登録等の基準に関する条例案", "ordinance"],
        ["第9号", "松本空港航空灯火等更新工事請負契約の締結について", "case"],
        ["第21号", "長野県道路公社の解散について", "case"],
      ]
    ),
    ...governorBills(
      R806_GOVERNOR,
      {
        introducedOn: "2026-06-23",
        decidedOn: "2026-06-26",
        result: "consented",
      },
      [
        [
          "第27号",
          "収用委員会委員及び収用委員会予備委員の選任について",
          "personnel",
        ],
        ["第28号", "教育委員会委員の選任について", "personnel"],
      ]
    ),
    ...governorBills(
      R806_GOVERNOR,
      {
        introducedOn: "2026-06-18",
        decidedOn: "2026-07-03",
        result: "approved",
      },
      [
        [
          "報第1号",
          "令和７年度長野県一般会計補正予算（第10号）の専決処分報告",
          "report",
        ],
        [
          "報第3号",
          "長野県県税条例の一部を改正する条例の専決処分報告",
          "report",
        ],
      ]
    ),
    ...governorBills(R806_GOVERNOR, { introducedOn: "2026-06-18" }, [
      [
        "報第16号",
        "令和７年度長野県一般会計予算の繰越しについて報告",
        "report",
      ],
    ]),
    ...[
      ["議第1号", "更生保護活動への支援の強化を求める意見書（案）"],
      ["議第7号", "義務教育の更なる充実を求める意見書（案）"],
      [
        "議第15号",
        "中東情勢の早期解決と物価高騰から国民の暮らしを守ることを求める意見書（案）",
      ],
    ].map(
      ([number, title]): SampleBill => ({
        number,
        title,
        kind: "opinion",
        decidedOn: "2026-06-26",
        result: "passed_as_is",
        sourceUrl: R806_MEMBER,
      })
    ),
  ],
};

export const SAMPLE_SESSIONS: readonly SampleSession[] = [
  NOVEMBER,
  SEPTEMBER,
  JUNE,
];

/** 初期データの会期と議案を入れる。審議の経過は、上程日と議決日から作る。 */
export async function seedSampleBills<TSchema extends Record<string, unknown>>(
  db: SqliteSeedContext<TSchema>["db"]
): Promise<void> {
  for (const sample of SAMPLE_SESSIONS) {
    const [session] = await db
      .insert(assemblySessions)
      .values({
        kind: "regular",
        year: sample.year,
        month: sample.month,
        sessionNumber: sample.sessionNumber,
        openedOn: sample.openedOn,
        closedOn: sample.closedOn,
        sourceUrl: sample.sourceUrl,
      })
      .returning();

    for (const sampleBill of sample.bills) {
      const parsed = parseBillNumber(sampleBill.number);
      if (!parsed) {
        throw new Error(`番号を読めない: ${sampleBill.number}`);
      }
      const publishStatus = sampleBill.publishStatus ?? "published";
      const [bill] = await db
        .insert(bills)
        .values({
          sessionId: session.id,
          numberSeries: parsed.series,
          number: parsed.number,
          title: sampleBill.title,
          kind: sampleBill.kind,
          submitter: BILL_SUBMITTER_BY_SERIES[parsed.series],
          submittingCommittee: sampleBill.submittingCommittee ?? null,
          introducedOn: sampleBill.introducedOn ?? null,
          decidedOn: sampleBill.decidedOn ?? null,
          result: sampleBill.result ?? null,
          sourceUrl: sampleBill.sourceUrl,
          publishStatus,
          // 更新情報（/feed.xml・トップの「最近の更新」）の見本になるよう、公開は開会日の
          // 15時（日本時間）、議決結果は議決日の17時（日本時間）に入れた扱いにする。
          publishedAt:
            publishStatus === "published"
              ? `${sample.openedOn}T06:00:00Z`
              : null,
          resultUpdatedAt:
            publishStatus === "published" && sampleBill.decidedOn
              ? `${sampleBill.decidedOn}T08:00:00Z`
              : null,
        })
        .returning();

      const steps = [
        ...(sampleBill.introducedOn
          ? [
              {
                step: "introduced" as const,
                occurredOn: sampleBill.introducedOn,
              },
            ]
          : []),
        ...(sampleBill.decidedOn && sampleBill.result
          ? [
              {
                step: "decided" as const,
                occurredOn: sampleBill.decidedOn,
                result: sampleBill.result,
              },
            ]
          : []),
      ];
      if (steps.length > 0) {
        await db
          .insert(billDeliberationSteps)
          .values(steps.map((step) => ({ ...step, billId: bill.id })));
      }
    }
  }
}
