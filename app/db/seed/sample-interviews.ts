import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import type { InterviewReportContent } from "#src/features/bill-interviews/shared/types/interview-report-values.ts";
import { computeInterviewReportStats } from "#src/features/bill-interviews/shared/utils/interview-report-material.ts";
import {
  assemblySessions,
  billInterviews,
  bills,
  type InterviewTurn,
  interviewReports,
  interviewResponses,
} from "../schema.ts";

/**
 * ローカルで AI インタビューを確かめるための見本（#88）。
 * - 令和8年11月定例会の第1号（db/seed/sample-bills.ts。解説の見本がある）に、開いた
 *   インタビュー（聞きたいことと質問の柱）
 * - 回答の見本が8件（確認待ちで AI の印つき・レポートに含めるもの6件・AI の確認に失敗）。
 *   対話と要約は画面を確かめるために書いた架空のもので、実際の回答ではない（個人の情報も
 *   入れていない。1件は、HTML らしい文字と URL らしい文字が文字のまま出ることを確かめる）
 * - 集計レポートの見本（#89）。「含める」とした6件をもとに、公開した版（公開できるのは、
 *   もとにした回答が5件以上のとき）。文は、回答を写さずにここで書いた架空のもの（AI が作った
 *   ものではない）。件数は回答から数える
 */

const SAMPLE_REPORT: InterviewReportContent = {
  overview:
    "【見本】寄せられた声は、道路や橋の修繕を急いでほしいという声と、工事の進め方や情報の出し方への注文に分かれた。仕事で修繕に関わる人からは、発注の時期が偏ると人手が足りなくなるという指摘があった。",
  themes: [
    {
      title: "【見本】傷んだ道路や橋を、計画を立てて直してほしい",
      prevalence: "many",
      body: "【見本】古い橋や、雨や雪で傷みやすい道を気にする声が多かった。急ぐ箇所から順に、長く使えるように直してほしいという考えが目立った。",
    },
    {
      title: "【見本】使ったお金と結果を分かるようにしてほしい",
      prevalence: "some",
      body: "【見本】予算の使い道や工事の結果を、あとから県民が確かめられる形で示してほしいという声があった。",
    },
    {
      title: "【見本】工事の時期と人手のつり合い",
      prevalence: "few",
      body: "【見本】年度の途中に発注がまとまると、現場の人手が足りなくなるおそれがあるという声が、仕事で関わる立場からあった。",
    },
  ],
  divergences: [
    "【見本】修繕を早く進めることを重く見る声と、工事の時期をならすことを重く見る声があった。",
  ],
  notes: [
    "【見本】回答は道路を日常的に使う人からのものが中心で、ほかの事業についての声はほとんどなかった。",
  ],
};

const QUESTIONS = [
  "【見本】この補正予算の事業で、あなたの暮らしや仕事に関わりそうなものはありますか。",
  "【見本】それは、どんな場面で関わりそうですか。",
  "【見本】いまの道路や橋について、困っていることはありますか。",
  "【見本】県にお金の使い方を決めてもらうとき、大事にしてほしいことは何ですか。",
  "【見本】ほかに、この議案について伝えたいことはありますか。",
] as const;

function transcript(answers: readonly string[]): InterviewTurn[] {
  return answers.flatMap((answer, index) => [
    { role: "interviewer" as const, content: QUESTIONS[index] ?? "" },
    { role: "participant" as const, content: answer },
  ]);
}

export async function seedSampleInterviews<
  TSchema extends Record<string, unknown>,
>(
  db: SqliteSeedContext<TSchema>["db"],
  actor: { id: string; name: string }
): Promise<void> {
  const [bill] = await db
    .select({ id: bills.id })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        eq(assemblySessions.year, 2026),
        eq(assemblySessions.month, 11),
        eq(bills.numberSeries, "governor"),
        eq(bills.number, 1)
      )
    );
  if (!bill) {
    throw new Error("見本の議案がない: 令和8年11月定例会 第1号");
  }
  const [interview] = await db
    .insert(billInterviews)
    .values({
      billId: bill.id,
      status: "open",
      goal: "【見本】補正予算で足す事業（道路と橋の修繕など）が、暮らしや仕事にどう関わるかを聞きたい。",
      pillars: [
        "補正予算の事業が、暮らしや仕事にどう関わるか",
        "いまの道路や橋で困っていること",
        "県のお金の使い方で大事にしてほしいこと",
      ],
      openedAt: "2026-12-09T00:00:00Z",
      updatedByName: actor.name,
    })
    .returning({ id: billInterviews.id });
  await db.insert(interviewResponses).values([
    {
      interviewId: interview.id,
      transcript: transcript([
        "【見本】通勤で使う橋の工事があると聞いて、関わりがありそうです。",
        "【見本】工事の間、回り道になると朝の時間が足りなくなります。",
        "【見本】冬に路面が凍る坂があって、こわいです。",
        "【見本】<b>急ぐところ</b>から先に直してほしい。くわしくは https://example.com/sample に書きました。",
        "【見本】特にありません。",
      ]),
      summary:
        "参加者は、通勤で使う橋の工事で回り道になることを心配している。冬に凍る坂があり、急ぐところから先に直してほしいと考えている。",
      stance: "directly_affected",
      consentVersion: "2026-12-11",
      answerCount: 5,
      submittedAt: "2026-12-10T01:20:00Z",
      aiCheckStatus: "done",
      aiFlags: ["off_topic"],
      aiCheckedAt: "2026-12-10T01:20:05Z",
    },
    {
      interviewId: interview.id,
      transcript: transcript([
        "【見本】仕事で建設の現場に関わっています。",
        "【見本】修繕の発注が年度の途中に増えると、人手が足りなくなることがあります。",
        "【見本】古い橋が多く、点検の結果を早く知りたいです。",
        "【見本】長く使えるように、計画を立てて直してほしいです。",
        "【見本】予算の説明を分かりやすく出してほしいです。",
      ]),
      summary:
        "参加者は、建設の仕事の立場から、年度の途中で発注が増えると人手が足りなくなると考えている。古い橋の点検の結果を早く知り、計画を立てて直してほしいと考えている。",
      stance: "professional",
      consentVersion: "2026-12-11",
      answerCount: 5,
      submittedAt: "2026-12-10T05:45:00Z",
      aiCheckStatus: "done",
      aiFlags: [],
      aiCheckedAt: "2026-12-10T05:45:04Z",
      reviewStatus: "included",
      reviewedAt: "2026-12-10T09:00:00Z",
      reviewedByUserId: actor.id,
      reviewedByName: actor.name,
    },
    {
      interviewId: interview.id,
      transcript: transcript([
        "【見本】直接は関わらないと思います。",
        "【見本】家族が車で通院していて、道路はよく使います。",
        "【見本】雨の日に水たまりができる道があります。",
        "【見本】使ったお金と結果を、あとで分かるようにしてほしいです。",
        "【見本】ありません。",
      ]),
      summary:
        "参加者は、家族の通院で道路をよく使う。雨の日に水たまりができる道があり、使ったお金と結果をあとで分かるようにしてほしいと考えている。",
      stance: null,
      consentVersion: "2026-12-11",
      answerCount: 5,
      submittedAt: "2026-12-11T02:10:00Z",
      aiCheckStatus: "failed",
      aiCheckErrorKind: "LLM のキーがない",
      aiCheckedAt: "2026-12-11T02:10:01Z",
    },
  ]);
  const included = await db
    .insert(interviewResponses)
    .values([
      {
        interviewId: interview.id,
        transcript: transcript([
          "【見本】家の近くの県道を毎日使います。",
          "【見本】子どもの送り迎えで通る道に、段差が増えてきました。",
          "【見本】雪どけのあと、道のへこみが目立ちます。",
          "【見本】どこをいつ直すのか、前もって知らせてほしいです。",
          "【見本】使ったお金の結果も見られるとうれしいです。",
        ]),
        summary:
          "参加者は、家の近くの県道を毎日使い、送り迎えの道の段差が増えたと感じている。どこをいつ直すかを前もって知らせ、結果も見られるようにしてほしいと考えている。",
        stance: "resident",
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: "2026-12-10T08:30:00Z",
        aiCheckStatus: "done",
        aiFlags: [],
        aiCheckedAt: "2026-12-10T08:30:04Z",
        reviewStatus: "included",
        reviewedAt: "2026-12-10T09:05:00Z",
        reviewedByUserId: actor.id,
        reviewedByName: actor.name,
      },
      {
        interviewId: interview.id,
        transcript: transcript([
          "【見本】仕事の配達で、山あいの道を走ります。",
          "【見本】橋が通れなくなると、配達の道順が大きく変わります。",
          "【見本】傷んだ橋の近くを通るとき、不安になります。",
          "【見本】危ないところから先に、順番を決めて直してほしいです。",
          "【見本】ありません。",
        ]),
        summary:
          "参加者は、配達の仕事で山あいの道を使い、橋が通れなくなると道順が大きく変わると考えている。危ないところから順番を決めて直してほしいと考えている。",
        stance: "directly_affected",
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: "2026-12-11T00:40:00Z",
        aiCheckStatus: "done",
        aiFlags: [],
        aiCheckedAt: "2026-12-11T00:40:03Z",
        reviewStatus: "included",
        reviewedAt: "2026-12-11T01:00:00Z",
        reviewedByUserId: actor.id,
        reviewedByName: actor.name,
      },
      {
        interviewId: interview.id,
        transcript: transcript([
          "【見本】バスで通学していて、道路の工事の影響を受けそうです。",
          "【見本】工事で道が狭くなると、バスが遅れることがあります。",
          "【見本】歩道が狭くて、雪の日は車道を歩くことになります。",
          "【見本】歩く人のことも考えて直してほしいです。",
          "【見本】ありません。",
        ]),
        summary:
          "参加者は、バスでの通学で工事の影響を受けそうだと考えている。歩道が狭く、雪の日に車道を歩くことがあり、歩く人のことも考えて直してほしいと考えている。",
        stance: "resident",
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: "2026-12-11T03:15:00Z",
        aiCheckStatus: "done",
        aiFlags: [],
        aiCheckedAt: "2026-12-11T03:15:04Z",
        reviewStatus: "included",
        reviewedAt: "2026-12-11T04:00:00Z",
        reviewedByUserId: actor.id,
        reviewedByName: actor.name,
      },
      {
        interviewId: interview.id,
        transcript: transcript([
          "【見本】農作物を運ぶのに、県道を使います。",
          "【見本】収穫の時期に工事が重なると困ります。",
          "【見本】大きな車がすれ違えない場所があります。",
          "【見本】工事の時期を、地元と相談して決めてほしいです。",
          "【見本】特にありません。",
        ]),
        summary:
          "参加者は、農作物を運ぶのに県道を使い、収穫の時期に工事が重なると困ると考えている。工事の時期を地元と相談して決めてほしいと考えている。",
        stance: "directly_affected",
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: "2026-12-11T05:20:00Z",
        aiCheckStatus: "done",
        aiFlags: [],
        aiCheckedAt: "2026-12-11T05:20:03Z",
        reviewStatus: "included",
        reviewedAt: "2026-12-11T06:00:00Z",
        reviewedByUserId: actor.id,
        reviewedByName: actor.name,
      },
      {
        interviewId: interview.id,
        transcript: transcript([
          "【見本】直接の関わりはあまりないと思います。",
          "【見本】たまに車で県の中を移動します。",
          "【見本】どの道がいつ工事なのか、調べにくいです。",
          "【見本】工事の予定を一か所で見られるようにしてほしいです。",
          "【見本】ありません。",
        ]),
        summary:
          "参加者は、どの道がいつ工事なのか調べにくいと感じている。工事の予定を一か所で見られるようにしてほしいと考えている。",
        stance: null,
        consentVersion: "2026-12-11",
        answerCount: 5,
        submittedAt: "2026-12-11T06:30:00Z",
        aiCheckStatus: "done",
        aiFlags: [],
        aiCheckedAt: "2026-12-11T06:30:04Z",
        reviewStatus: "included",
        reviewedAt: "2026-12-11T07:00:00Z",
        reviewedByUserId: actor.id,
        reviewedByName: actor.name,
      },
    ])
    .returning({ id: interviewResponses.id });
  // レポートの材料は「含める」とした回答（上の5件と、はじめの見本の2件目）。
  const material = await db
    .select({
      id: interviewResponses.id,
      stance: interviewResponses.stance,
      submittedAt: interviewResponses.submittedAt,
    })
    .from(interviewResponses)
    .where(
      and(
        eq(interviewResponses.interviewId, interview.id),
        eq(interviewResponses.reviewStatus, "included")
      )
    );
  const stats = computeInterviewReportStats(material);
  if (!stats || included.length !== 5) {
    throw new Error("見本のレポートの材料がない");
  }
  await db.insert(interviewReports).values({
    interviewId: interview.id,
    content: SAMPLE_REPORT,
    stats,
    materialResponseIds: material.map((row) => row.id),
    generatedAt: "2026-12-11T03:00:00Z",
    modelId: "claude-sonnet-5-5",
    publishStatus: "published",
    publishedContent: SAMPLE_REPORT,
    publishedStats: stats,
    publishedAt: "2026-12-11T04:00:00Z",
    firstPublishedAt: "2026-12-11T04:00:00Z",
    revision: 2,
    editedByName: actor.name,
  });
}
