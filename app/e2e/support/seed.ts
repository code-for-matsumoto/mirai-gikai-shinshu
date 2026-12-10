import { defineSeed } from "void/seed";
import seedLocal from "../../db/seed.ts";
import { seedSampleRosterDraft } from "../../db/seed/sample-roster.ts";
import type {
  assemblySessions,
  billChangeCandidates,
  billExplanations,
  bills,
  petitionChangeCandidates,
  petitions,
} from "../../db/schema.ts";

/**
 * 通しのテスト（`pnpm test:e2e`）の DB。ローカル用の初期データ（db/seed.ts）に、
 * 管理画面のテストに使う会期・議案・変更の候補を足す。
 *
 * - 県議会サイトには取りに行かない。件名などは、テストのために作ったもの
 * - 実際の会期と重ならないよう、令和2年8月の臨時会にする（取り込みの対象にならない）
 * - テストごとに別の議案を使う（並べて動かしても、ほかのテストの結果に左右されない）
 * - 名簿は、公開している架空の名簿（db/seed/sample-roster.ts）に1人足した下書きの版を足す
 */
const SOURCE_URL = "https://example.com/e2e/bills.html";

type Schema = {
  assemblySessions: typeof assemblySessions;
  bills: typeof bills;
  billChangeCandidates: typeof billChangeCandidates;
  billExplanations: typeof billExplanations;
  petitions: typeof petitions;
  petitionChangeCandidates: typeof petitionChangeCandidates;
};

export default defineSeed<Schema & Parameters<typeof seedLocal>[0]["schema"]>(
  async (context) => {
    await seedLocal(context);
    const { db, schema } = context;

    const [session] = await db
      .insert(schema.assemblySessions)
      .values({
        kind: "extraordinary",
        year: 2020,
        month: 8,
        openedOn: "2020-08-17",
        closedOn: "2020-08-20",
        sourceUrl: "https://example.com/e2e/session.html",
      })
      .returning();

    const bill = (number: number, title: string, published: boolean) => ({
      sessionId: session.id,
      numberSeries: "governor" as const,
      number,
      title,
      kind: "ordinance" as const,
      submitter: "governor" as const,
      introducedOn: "2020-08-17",
      sourceUrl: SOURCE_URL,
      publishStatus: published ? ("published" as const) : ("draft" as const),
    });

    const created = await db
      .insert(schema.bills)
      .values([
        // 「下書きを公開する」のテストに使う。
        bill(901, "通しのテスト用の条例案（下書き）", false),
        // 「変更の候補をまとめて反映する」のテストに使う。
        bill(902, "通しのテスト用の条例案（候補あり1）", true),
        bill(903, "通しのテスト用の条例案（候補あり2）", true),
        bill(904, "通しのテスト用の条例案（候補あり3）", true),
        // 候補の「変更前」が議案のいまの値と違う（先に手で直された）。反映されずに残る。
        bill(905, "通しのテスト用の条例案（候補が古い）", true),
        // 解説を書いて、プレビューで確かめ、公開するテストに使う。
        bill(906, "通しのテスト用の条例案（解説を書く）", true),
        // プレビューの URL を作り直すテストに使う（議案も下書き）。
        bill(907, "通しのテスト用の条例案（プレビュー）", false),
        // 訂正の記録を足すテストに使う。
        bill(908, "通しのテスト用の条例案（訂正）", true),
        // 議案の画面で、確かめる項目にチェックして公開するテストに使う。
        bill(909, "通しのテスト用の条例案（確かめて公開）", false),
        // 確かめる項目の印なしで送っても公開されないテストに使う。
        bill(910, "通しのテスト用の条例案（印なしで送る）", false),
        // 解説を公開すると、更新情報のフィードに出るテストに使う（e2e/feed.e2e.ts）。
        bill(911, "通しのテスト用の条例案（更新情報）", true),
        // 公開ページから誤りを知らせ、管理画面で対応済みにするテストに使う（e2e/error-reports.e2e.ts）。
        bill(912, "通しのテスト用の条例案（誤りの報告）", true),
        // テーマを付け、注目の議案にするテストに使う（e2e/themes-search.e2e.ts）。
        bill(913, "通しのテスト用の条例案（テーマと注目）", true),
      ])
      .returning();
    const byNumber = new Map(created.map((row) => [row.number, row.id]));

    // 「会期の下書きを全部公開」のテストに使う会期（ほかのテストの下書きを巻き込まないよう、別の会期にする）。
    const [bulkSession] = await db
      .insert(schema.assemblySessions)
      .values({
        kind: "extraordinary",
        year: 2020,
        month: 10,
        openedOn: "2020-10-19",
        closedOn: "2020-10-21",
        sourceUrl: "https://example.com/e2e/session-bulk.html",
      })
      .returning();
    await db.insert(schema.bills).values(
      [921, 922].map((number) => ({
        ...bill(
          number,
          `通しのテスト用の条例案（全部公開${number - 920}）`,
          false
        ),
        sessionId: bulkSession.id,
        introducedOn: "2020-10-19",
      }))
    );

    const decision = (from: string | null) => [
      { field: "decidedOn" as const, from, to: "2020-08-20" },
      { field: "result" as const, from: from && "passed", to: "passed_as_is" },
    ];
    await db.insert(schema.billChangeCandidates).values(
      [902, 903, 904, 905].map((number) => ({
        billId: byNumber.get(number) as number,
        changes: decision(number === 905 ? "2020-08-19" : null),
        sourceUrl: SOURCE_URL,
      }))
    );

    // 請願・陳情（e2e/admin-petitions.e2e.ts）。件名は架空のもの。請願者の名前は持たない。
    const petition = (number: number, title: string, published: boolean) => ({
      sessionId: session.id,
      kind: "chinjo" as const,
      number,
      title,
      sourceUrl: "https://example.com/e2e/petitions.html",
      publishStatus: published ? ("published" as const) : ("draft" as const),
    });
    const createdPetitions = await db
      .insert(schema.petitions)
      .values([
        // 「下書きを確かめて公開する」のテストに使う。
        petition(991, "通しのテスト用の陳情（下書き）", false),
        // 「変更の候補を反映する」のテストに使う。
        petition(992, "通しのテスト用の陳情（候補あり）", true),
        // 編集の画面のアクセシビリティの点検に使う（公開しない）。
        petition(993, "通しのテスト用の陳情（点検）", false),
      ])
      .returning();
    await db.insert(schema.petitionChangeCandidates).values({
      petitionId: createdPetitions[1].id,
      changes: [
        { field: "result" as const, from: null, to: "adopted" },
        { field: "decidedOn" as const, from: null, to: "2020-08-20" },
      ],
      sourceUrl: "https://example.com/e2e/petitions.html",
    });

    // 「名簿の下書きを公開する」のテストに使う。公開している架空の名簿に1人足した版。
    await seedSampleRosterDraft(db);
    // 下書きの解説（管理画面の解説の画面のアクセシビリティの点検に使う。公開はしない）。
    await db.insert(schema.billExplanations).values({
      billId: byNumber.get(905) as number,
      level: "standard",
      headline: "通しのテスト用の解説の見出し（下書き）",
      summary: "通しのテスト用の要約です。",
      body: "## 見出し\n\n通しのテスト用の本文です。",
      origin: "human",
      sources: [],
    });
  }
);
