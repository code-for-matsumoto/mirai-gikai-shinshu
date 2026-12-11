import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import {
  assemblySessions,
  billInterviews,
  bills,
  type InterviewTurn,
  interviewResponses,
} from "../schema.ts";

/**
 * ローカルで AI インタビューを確かめるための見本（#88）。
 * - 令和8年11月定例会の第1号（db/seed/sample-bills.ts。解説の見本がある）に、開いた
 *   インタビュー（聞きたいことと質問の柱）
 * - 回答の見本が3件（確認待ちで AI の印つき・レポートに含める・AI の確認に失敗）。
 *   対話と要約は画面を確かめるために書いた架空のもので、実際の回答ではない（個人の情報も
 *   入れていない。1件は、HTML らしい文字と URL らしい文字が文字のまま出ることを確かめる）
 */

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
}
