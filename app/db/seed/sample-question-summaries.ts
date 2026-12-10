import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import type {
  AiQuestionSummaryItem,
  MinutesSource,
  QuestionSummaryItem,
} from "#src/features/question-summaries/shared/types/question-summary-values.ts";
import { speakerKey } from "#src/features/question-notices/shared/utils/speaker-links.ts";
import type { Database } from "#src/lib/database.ts";
import {
  aiQuestionSummaryDrafts,
  assemblySessions,
  questionSummaries,
  questionSummaryRuns,
} from "../schema.ts";

/**
 * ローカルで質問の要約の公開ページと管理画面を確かめるための、架空の要約。
 *
 * 発言者は、架空の発言通告（db/seed/sample-question-notices.ts）の議員。要約の文も、会議録の
 * 出典の URL も作ったもの（県議会の会議録は写していない。県の職員の名前も入れていない）。
 * - 試田 一郎（一般質問）: 公開している要約（人が書いた扱い）
 * - 例山 花子（代表質問）: まだ書いていない要約と、AI が作り終えた下書き（取り込む前）
 */

const PUBLISHED_AT = "2026-12-10T01:00:00Z";

const SAMPLE_SOURCE: MinutesSource = {
  title: "見本の会議録（令和8年11月定例会 第4号）",
  url: "https://example.com/sample/minutes-04.pdf",
  pageUrl: "https://example.com/sample/minutes.html",
  pdfPageFrom: 12,
  pdfPageTo: 18,
  checkedOn: "2026-12-10",
};

const PUBLISHED_ITEMS: QuestionSummaryItem[] = [
  {
    heading: "見本の森の手入れ",
    noticeTopic: "見本の項目：森林の整備について",
    question:
      "（見本）手入れの遅れている森が増えていることを挙げ、間伐をどう進めるかを尋ねた。",
    answers: [
      {
        responder: "林務部長",
        answer:
          "（見本）来年度から、間伐する面積を今の2割増しにする計画を立てると答えた。",
      },
    ],
  },
  {
    heading: "見本の地域の路線バス",
    noticeTopic: "見本の項目：中山間地の交通について",
    question:
      "（見本）路線バスの本数が減った地域で、通院や通学の足をどう守るかを尋ねた。",
    answers: [
      {
        responder: "交通政策局長",
        answer:
          "（見本）市町村と一緒に、予約して乗る乗合タクシーを広げる考えを示した。",
      },
      {
        responder: "知事",
        answer:
          "（見本）地域の交通は暮らしの土台で、県も費用を支えると述べた。",
      },
    ],
  },
];

const AI_DRAFT_ITEMS: AiQuestionSummaryItem[] = [
  {
    heading: "見本の保育所の空き",
    noticeTopic: "見本の項目：子育ての支援について",
    question: "（見本）保育所に入れない子どもの数と、その減らし方を尋ねた。",
    answers: [
      {
        responder: "県民文化部長",
        answer: "（見本）4月の時点で12人だったと述べ、保育士を増やすと答えた。",
      },
    ],
    excerpts: [
      { text: "（見本）4月1日現在で12人となっております", found: true },
      { text: "（見本）保育士の確保に努めてまいります", found: false },
    ],
    copiedRun: 18,
    personalNames: [],
  },
];

async function findSessionId(db: Database): Promise<number> {
  const [session] = await db
    .select({ id: assemblySessions.id })
    .from(assemblySessions)
    .where(
      and(
        eq(assemblySessions.kind, "regular"),
        eq(assemblySessions.year, 2026),
        eq(assemblySessions.month, 11)
      )
    )
    .limit(1);
  if (!session) {
    throw new Error("令和8年11月定例会の初期データがない");
  }
  return session.id;
}

/** 架空の要約を入れる。発言通告（seedSampleQuestionNotices）のあとに呼ぶ。 */
export async function seedSampleQuestionSummaries<
  TSchema extends Record<string, unknown>,
>(seedDb: SqliteSeedContext<TSchema>["db"]): Promise<void> {
  // 初期データの DB（ローカルの SQLite）を、drizzle の型付きの形で使う（batch は使わない）。
  const db = seedDb as unknown as Database;
  const sessionId = await findSessionId(db);
  await db.insert(questionSummaries).values({
    sessionId,
    kind: "general",
    speakerKey: speakerKey("試田 一郎", "ためしだ いちろう"),
    speakerName: "試田 一郎",
    items: PUBLISHED_ITEMS,
    source: SAMPLE_SOURCE,
    origin: "human",
    publishStatus: "published",
    publishedItems: PUBLISHED_ITEMS,
    publishedSource: SAMPLE_SOURCE,
    publishedOrigin: "human",
    publishedAt: PUBLISHED_AT,
  });

  const [draft] = await db
    .insert(questionSummaries)
    .values({
      sessionId,
      kind: "representative",
      speakerKey: speakerKey("例山 花子", "れいやま はなこ"),
      speakerName: "例山 花子",
      items: [],
      origin: "human",
    })
    .returning();
  const [run] = await db
    .insert(questionSummaryRuns)
    .values({
      summaryId: draft.id,
      workflowInstanceId: "sample-question-summary",
      status: "succeeded",
      modelId: "claude-sonnet-5-5",
      actorUserId: "sample-seed",
      actorName: "見本の管理者",
      source: SAMPLE_SOURCE,
      sourceTextLength: 4_800,
      startedAt: "2026-12-10T00:00:00Z",
      finishedAt: "2026-12-10T00:01:10Z",
      durationMs: 70_000,
      inputTokens: 6_200,
      outputTokens: 1_400,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 300,
      estimatedCostMicroUsd: 39_600,
    })
    .returning();
  await db.insert(aiQuestionSummaryDrafts).values({
    runId: run.id,
    summaryId: draft.id,
    items: AI_DRAFT_ITEMS,
    gaps: ["（見本）待機している子どもの地域ごとの数は、答弁になかった。"],
    // 取り込まないまま30日たつと消えるので、作った時刻は seed を入れた時刻にする。
  });
}
