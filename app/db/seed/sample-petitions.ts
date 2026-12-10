import type { SqliteSeedContext } from "void/seed";
import { and, eq } from "void/db";
import type {
  PetitionKind,
  PetitionPublishStatus,
  PetitionResult,
} from "#src/features/petitions/shared/types/petition-values.ts";
import { assemblySessions, petitions } from "../schema.ts";

/**
 * ローカルで公開ページと管理画面を確かめるための、請願・陳情の初期データ。
 *
 * 件名・受理番号・委員会は、どれも架空のもの（「見本」と付けてある）。県議会サイトの
 * 請願・陳情を写していない。請願者・陳情者の名前と住所は、もともと持たない。
 * 会期は、db/seed/sample-bills.ts が入れた令和8年9月・11月定例会を使う。
 * 出典の URL も架空のもの（県議会サイトのページには、この件名はない）。
 * 受理番号は、実物の番号と重ならないよう 9000 番台にしてある（手元で実物を取り込んでも、
 * 架空のものが書き換わったり、変更の候補になったりしないようにするため）。
 */

type SamplePetition = {
  kind: PetitionKind;
  number: number;
  title: string;
  committeeName?: string;
  result?: PetitionResult;
  decidedOn?: string;
  publishStatus?: PetitionPublishStatus;
};

const SAMPLE_SOURCE = "https://example.com/sample/petitions";

const SAMPLES: { year: number; month: number; items: SamplePetition[] }[] = [
  {
    year: 2026,
    month: 11,
    items: [
      {
        kind: "seigan",
        number: 9001,
        title: "見本村の県道の歩道の整備を求めることについて",
        committeeName: "見本建設委員会",
      },
      {
        kind: "chinjo",
        number: 9001,
        title: "見本地域の路線バスの運行の維持について",
        committeeName: "見本総務企画警察委員会",
      },
      {
        kind: "chinjo",
        number: 9002,
        title: "見本高校の通学路の安全対策について",
        committeeName: "見本文教企業委員会",
        result: "withdrawn",
        decidedOn: "2026-12-04",
      },
      {
        kind: "chinjo",
        number: 9003,
        title: "見本町の河川の改修について（下書き）",
        publishStatus: "draft",
      },
    ],
  },
  {
    year: 2026,
    month: 9,
    items: [
      {
        kind: "seigan",
        number: 9101,
        title: "見本の私学への助成の充実について",
        result: "adopted",
        decidedOn: "2026-10-14",
      },
      {
        kind: "chinjo",
        number: 9101,
        title: "見本の農業用水路の改修について",
        result: "rejected",
        decidedOn: "2026-10-14",
      },
      {
        kind: "chinjo",
        number: 9102,
        title: "見本の森林の整備の推進について",
        result: "continued",
        decidedOn: "2026-10-14",
      },
    ],
  },
];

/** 初期データの請願・陳情を入れる。会期は、先に入れた議案の初期データのものを使う。 */
export async function seedSamplePetitions<
  TSchema extends Record<string, unknown>,
>(db: SqliteSeedContext<TSchema>["db"]): Promise<void> {
  for (const sample of SAMPLES) {
    const [session] = await db
      .select({ id: assemblySessions.id })
      .from(assemblySessions)
      .where(
        and(
          eq(assemblySessions.kind, "regular"),
          eq(assemblySessions.year, sample.year),
          eq(assemblySessions.month, sample.month)
        )
      );
    if (!session) {
      throw new Error(`会期がない: ${sample.year}年${sample.month}月`);
    }
    const sourceUrl = `${SAMPLE_SOURCE}-${sample.year}-${sample.month}.html`;
    await db.insert(petitions).values(
      sample.items.map((item) => ({
        sessionId: session.id,
        kind: item.kind,
        number: item.number,
        title: item.title,
        committeeName: item.committeeName ?? null,
        result: item.result ?? null,
        decidedOn: item.decidedOn ?? null,
        sourceUrl,
        publishStatus: item.publishStatus ?? ("published" as const),
      }))
    );
  }
}
