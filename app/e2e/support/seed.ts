import { defineSeed, type SqliteSeedContext } from "void/seed";
import seedLocal from "../../db/seed.ts";
import { seedQuestionNoticeSnapshot } from "../../db/seed/sample-question-notices.ts";
import { seedSampleRosterDraft } from "../../db/seed/sample-roster.ts";
import type {
  aiDraftBatches,
  aiDraftBatchItems,
  aiDraftRuns,
  aiExplanationDrafts,
  assemblySessions,
  billChangeCandidates,
  billExplanations,
  billInterviews,
  bills,
  interviewReports,
  interviewResponses,
  petitionChangeCandidates,
  petitions,
} from "../../db/schema.ts";
import { computeInterviewReportStats } from "#src/features/bill-interviews/shared/utils/interview-report-material.ts";
import { E2E_REPORT_COPIED_ANSWER } from "./interview-report-sample.ts";

/**
 * 通しのテスト（`pnpm test:e2e`）の DB。ローカル用の初期データ（db/seed.ts）に、
 * 管理画面のテストに使う会期・議案・変更の候補を足す。
 *
 * - 県議会サイトには取りに行かない。件名などは、テストのために作ったもの
 * - 実際の会期と重ならないよう、令和2年8月の臨時会にする（取り込みの対象にならない）
 * - テストごとに別の議案を使う（並べて動かしても、ほかのテストの結果に左右されない）
 * - 名簿は、公開している架空の名簿（db/seed/sample-roster.ts）に1人足した下書きの版を足す
 * - 発言通告は、名簿と一致しない発言者（確認待ち）を1人含む下書きの版を足す
 */
const SOURCE_URL = "https://example.com/e2e/bills.html";

type Schema = {
  assemblySessions: typeof assemblySessions;
  bills: typeof bills;
  billChangeCandidates: typeof billChangeCandidates;
  billExplanations: typeof billExplanations;
  billInterviews: typeof billInterviews;
  interviewResponses: typeof interviewResponses;
  interviewReports: typeof interviewReports;
  petitions: typeof petitions;
  petitionChangeCandidates: typeof petitionChangeCandidates;
  aiDraftRuns: typeof aiDraftRuns;
  aiExplanationDrafts: typeof aiExplanationDrafts;
  aiDraftBatches: typeof aiDraftBatches;
  aiDraftBatchItems: typeof aiDraftBatchItems;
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
        // AI の下書きを確かめて、解説に取り込むテストに使う（e2e/ai-drafts.e2e.ts）。
        bill(914, "通しのテスト用の条例案（AI の下書き）", false),
        // AI インタビューを開くと、議案のページに入口が出るテストに使う（e2e/interviews.e2e.ts）。
        bill(915, "通しのテスト用の条例案（AI インタビュー）", true),
        // AI インタビューのレポートを直して公開するテストに使う（e2e/interview-reports.e2e.ts）。
        bill(916, "通しのテスト用の条例案（インタビューのレポート）", true),
        // 回答が5件より少ないレポートは公開できないテストに使う（e2e/interview-reports.e2e.ts）。
        bill(917, "通しのテスト用の条例案（回答の少ないレポート）", true),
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

    // 当初予算を入れて公開し、関係する議案として結びつけるテストに使う（e2e/budgets.e2e.ts）。
    await db.insert(schema.bills).values({
      ...bill(923, "通しのテスト用の予算案（当初予算）", true),
      kind: "budget" as const,
    });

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
    // 「発言通告の確認待ちの発言者を結びつけて公開する」のテストに使う（e2e/admin-question-notices.e2e.ts）。
    // 1人は架空の名簿の議員、もう1人は名簿と表記が違う（確認待ちになる）。
    await seedQuestionNoticeSnapshot(db, {
      sessionId: session.id,
      sourceUrl: "https://example.com/e2e/questions.html",
      publish: false,
      entries: [
        {
          kind: "general",
          speakingOn: "2020-08-18",
          speakingOrder: 1,
          speakerName: "模擬 三郎",
          speakerKana: "もぎ さぶろう",
          factionLabel: "見本会",
          topics: ["通しのテスト用の項目：橋の点検について"],
        },
        {
          kind: "general",
          speakingOn: "2020-08-18",
          speakingOrder: 2,
          speakerName: "架空 治郎",
          speakerKana: "かくう じろう",
          factionLabel: "無所属",
          topics: ["通しのテスト用の項目：用水路の改修について"],
        },
      ],
    });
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

    await seedAiDraft(db, schema, byNumber.get(914) as number);

    // AI インタビューのテストに使う（e2e/interviews.e2e.ts）。公開している解説と、
    // 聞きたいことと柱を保存した、閉じたインタビュー。管理者が開くと入口が出る。
    const interviewBillId = byNumber.get(915) as number;
    const interviewExplanation = {
      headline: "通しのテスト用の解説の見出し（インタビュー）",
      summary: "通しのテスト用の要約です。",
      body: "通しのテスト用の本文です。",
      origin: "human" as const,
      sources: [],
    };
    await db.insert(schema.billExplanations).values({
      billId: interviewBillId,
      level: "standard",
      ...interviewExplanation,
      publishStatus: "published",
      publishedHeadline: interviewExplanation.headline,
      publishedSummary: interviewExplanation.summary,
      publishedBody: interviewExplanation.body,
      publishedOrigin: interviewExplanation.origin,
      publishedSources: interviewExplanation.sources,
      publishedAt: "2020-08-18T00:00:00Z",
      firstPublishedAt: "2020-08-18T00:00:00Z",
    });
    await db.insert(schema.billInterviews).values({
      billId: interviewBillId,
      goal: "通しのテスト用の、聞きたいこと。",
      pillars: [
        "通しのテスト用の柱1",
        "通しのテスト用の柱2",
        "通しのテスト用の柱3",
      ],
    });

    await seedInterviewReports(db, schema, {
      enough: byNumber.get(916) as number,
      tooFew: byNumber.get(917) as number,
    });

    // 会期の議案の下書きを、AI にまとめて作らせる画面のテストに使う会期（e2e/ai-draft-batches.e2e.ts）。
    // ほかのテストの議案を巻き込まないよう、別の会期にする。
    const [batchSession] = await db
      .insert(schema.assemblySessions)
      .values({
        kind: "extraordinary",
        year: 2020,
        month: 12,
        openedOn: "2020-12-14",
        closedOn: "2020-12-16",
        sourceUrl: "https://example.com/e2e/session-batch.html",
      })
      .returning();
    const batchBills = await db
      .insert(schema.bills)
      .values(
        [
          [931, "通しのテスト用の条例案（まとめて1）"],
          [932, "通しのテスト用の条例案（まとめて2）"],
          [933, "通しのテスト用の条例案（解説あり）"],
        ].map(([number, title]) => ({
          ...bill(number as number, title as string, false),
          sessionId: batchSession.id,
          introducedOn: "2020-12-14",
        }))
      )
      .returning();
    // 解説のある議案は、はじめは選ばれない。
    await db.insert(schema.billExplanations).values({
      billId: batchBills[2].id,
      level: "standard",
      headline: "通しのテスト用の解説の見出し（まとめての対象外）",
      summary: "通しのテスト用の要約です。",
      body: "通しのテスト用の本文です。",
      origin: "human",
      sources: [],
    });
    // 途中で止めた、まとめての実行の記録（LLM は呼んでいない。資料の本文は持たない）。
    const [batch] = await db
      .insert(schema.aiDraftBatches)
      .values({
        sessionId: batchSession.id,
        workflowInstanceId: "e2e-ai-draft-batch",
        status: "stopped",
        stopReason: "requested",
        modelId: "claude-sonnet-5-5",
        actorUserId: "e2e-seed",
        actorName: "通しのテストの管理者",
        sources: [
          {
            title: "通しのテスト用の会期の資料",
            publisher: "架空の県 総務部",
            url: "https://example.com/e2e/batch-source.pdf",
            pageUrl: "https://example.com/e2e/batch-source.html",
            checkedOn: "2020-12-10",
          },
        ],
        sourceTextLength: 200,
        targetCount: 2,
        skippedCount: 1,
        costLimitMicroUsd: 5_000_000,
        stopRequestedAt: "2020-12-10T01:01:00Z",
        stopRequestedByName: "通しのテストの管理者",
        startedAt: "2020-12-10T01:00:00Z",
        lastProgressAt: "2020-12-10T01:01:00Z",
        finishedAt: "2020-12-10T01:01:30Z",
      })
      .returning();
    await db.insert(schema.aiDraftBatchItems).values([
      {
        batchId: batch.id,
        billId: batchBills[0].id,
        position: 0,
        status: "skipped" as const,
        note: "この議案の下書きを、ほかで作っている最中だった",
      },
      {
        batchId: batch.id,
        billId: batchBills[1].id,
        position: 1,
        status: "pending" as const,
      },
    ]);
  }
);

/**
 * AI が作り終えた下書き（LLM は呼ばない。文は、テストのために書いた架空のもの）。
 * 「ふつう」には人が書いた書きかけの版を置き、取り込むと置き換わることを確かめる。
 */
async function seedAiDraft(
  db: SqliteSeedContext<Schema>["db"],
  schema: Schema,
  billId: number
): Promise<void> {
  const source = {
    title: "通しのテスト用の説明資料",
    publisher: "架空の県 総務部",
    url: "https://example.com/e2e/ai-source.pdf",
    pageUrl: "https://example.com/e2e/ai-source.html",
    checkedOn: "2020-08-17",
  };
  const [run] = await db
    .insert(schema.aiDraftRuns)
    .values({
      billId,
      workflowInstanceId: "e2e-ai-draft",
      status: "succeeded",
      modelId: "claude-sonnet-5-5",
      actorUserId: "e2e-seed",
      actorName: "通しのテストの管理者",
      sources: [source],
      sourceTextLength: 120,
      finishedAt: "2020-08-17T01:02:00Z",
      startedAt: "2020-08-17T01:00:00Z",
      durationMs: 83_000,
      inputTokens: 5_200,
      outputTokens: 3_100,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 900,
      estimatedCostMicroUsd: 41_400,
    })
    .returning();
  const claims = [
    {
      statement: "手数料を 300 円から 400 円にする",
      sourceNumbers: [1],
      excerpt: "手数料の額を300円から400円に改める",
      excerptFound: true,
    },
    {
      statement: "来年の4月から変わる",
      sourceNumbers: [1],
      excerpt: "令和3年4月1日から施行する",
      excerptFound: false,
    },
  ];
  await db.insert(schema.aiExplanationDrafts).values(
    (["standard", "detailed"] as const).map((level) => ({
      runId: run.id,
      billId,
      level,
      headline: `AI の下書きの見出し（${level === "standard" ? "ふつう" : "くわしく"}）`,
      summary: "架空の手数料を 300 円から 400 円にする条例案です。",
      body: "## 何が変わるか\n\n架空の手数料が、300 円から 400 円になります。",
      claims,
      gaps: ["値上げの理由は、資料に書かれていませんでした。"],
    }))
  );
  await db.insert(schema.billExplanations).values({
    billId,
    level: "standard",
    headline: "人が書いた見出し（AI の下書きで置き換わる）",
    summary: "人が書いた要約です。",
    body: "人が書いた本文です。",
    origin: "human",
    sources: [],
  });
}

/** 答えは5つ（CHECK 制約）。1つめに目印の文を置き、ほかは短い決まった文にする。 */
function reportTurns(answer: string) {
  return [
    answer,
    "はい。",
    "特にありません。",
    "わかりません。",
    "以上です。",
  ].flatMap((text, index) => [
    {
      role: "interviewer" as const,
      content: `通しのテストの質問${index + 1}です。`,
    },
    { role: "participant" as const, content: text },
  ]);
}

/**
 * 閉じたインタビューに、「含める」とした架空の回答と、AI が作った体の書きかけのレポート
 * （公開していない）を入れる。回答は、2020-08-18 か 08-19 に受け付けた体にする（公開ページの
 * 期間の表示を確かめるため）。
 */
async function seedReportWithResponses(
  db: SqliteSeedContext<Schema>["db"],
  schema: Schema,
  input: {
    billId: number;
    goal: string;
    answers: { text: string; summary: string; day: "18" | "19" }[];
    overview: string;
  }
): Promise<void> {
  const [interview] = await db
    .insert(schema.billInterviews)
    .values({
      billId: input.billId,
      goal: input.goal,
      pillars: ["通しのテスト用の柱1", "通しのテスト用の柱2"],
    })
    .returning({ id: schema.billInterviews.id });
  const responses = await db
    .insert(schema.interviewResponses)
    .values(
      input.answers.map((answer, index) => ({
        interviewId: interview.id,
        transcript: reportTurns(answer.text),
        summary: answer.summary,
        stance: index % 2 === 0 ? ("resident" as const) : null,
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: `2020-08-${answer.day}T0${index}:00:00Z`,
        reviewStatus: "included" as const,
        reviewedAt: `2020-08-${answer.day}T09:00:00Z`,
        reviewedByName: "通しのテスト",
      }))
    )
    .returning({
      id: schema.interviewResponses.id,
      stance: schema.interviewResponses.stance,
      submittedAt: schema.interviewResponses.submittedAt,
    });
  const stats = computeInterviewReportStats(responses);
  if (!stats) {
    throw new Error("通しのテストのレポートの材料がない");
  }
  await db.insert(schema.interviewReports).values({
    interviewId: interview.id,
    content: {
      overview: input.overview,
      themes: [
        {
          title: "通しのテスト用の主な声",
          prevalence: "some",
          body: "窓口や手続きを使いやすくしてほしいという声があった。",
        },
      ],
      divergences: [],
      notes: ["通しのテスト用の、読むときの注意。"],
    },
    stats,
    materialResponseIds: responses.map((row) => row.id),
    generatedAt: "2020-08-20T00:00:00Z",
    modelId: "claude-sonnet-5-5",
  });
}

/**
 * AI インタビューのレポートのテストに使う（e2e/interview-reports.e2e.ts）。
 * - 第916号: 「含める」とした架空の回答5件（公開できる最低の数）。レポートの全体のまとめは、
 *   回答の文を長く写してある（写しの疑いの印が付き、直すまで公開できない）
 * - 第917号: 「含める」とした架空の回答4件（公開できる数に足りない）
 */
async function seedInterviewReports(
  db: SqliteSeedContext<Schema>["db"],
  schema: Schema,
  billIds: { enough: number; tooFew: number }
): Promise<void> {
  await seedReportWithResponses(db, schema, {
    billId: billIds.enough,
    goal: "通しのテスト用の、聞きたいこと（レポート）。",
    answers: [
      {
        text: E2E_REPORT_COPIED_ANSWER,
        summary: "参加者は、窓口の受付時間を延ばしてほしいと考えている。",
        day: "18",
      },
      {
        text: "通しのテストの回答で、手続きを短くしてほしいです。",
        summary: "参加者は、手続きを短くしてほしいと考えている。",
        day: "18",
      },
      {
        text: "通しのテストの回答で、書類の書き方の見本がほしいです。",
        summary: "参加者は、書類の書き方の見本がほしいと考えている。",
        day: "18",
      },
      {
        text: "通しのテストの回答で、土曜日にも窓口を開けてほしいです。",
        summary: "参加者は、土曜日にも窓口を開けてほしいと考えている。",
        day: "19",
      },
      {
        text: "通しのテストの回答で、待ち時間を知らせてほしいです。",
        summary: "参加者は、窓口の待ち時間を知らせてほしいと考えている。",
        day: "19",
      },
    ],
    overview: `窓口についての声があった。${E2E_REPORT_COPIED_ANSWER}。`,
  });
  await seedReportWithResponses(db, schema, {
    billId: billIds.tooFew,
    goal: "通しのテスト用の、聞きたいこと（回答の少ないレポート）。",
    answers: [1, 2, 3, 4].map((n) => ({
      text: `通しのテストの少ない回答${n}で、窓口を使いやすくしてほしいです。`,
      summary: `参加者${n}は、窓口を使いやすくしてほしいと考えている。`,
      day: n <= 2 ? ("18" as const) : ("19" as const),
    })),
    overview: "通しのテストの、回答の少ないレポートの全体のまとめ。",
  });
}
