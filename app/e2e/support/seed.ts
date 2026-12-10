import { defineSeed } from "void/seed";
import seedLocal from "../../db/seed.ts";
import { seedSampleRosterDraft } from "../../db/seed/sample-roster.ts";
import type {
  assemblySessions,
  billChangeCandidates,
  bills,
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
      ])
      .returning();
    const byNumber = new Map(created.map((row) => [row.number, row.id]));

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

    // 「名簿の下書きを公開する」のテストに使う。公開している架空の名簿に1人足した版。
    await seedSampleRosterDraft(db);
  }
);
