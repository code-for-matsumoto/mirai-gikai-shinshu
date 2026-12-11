import { and, eq } from "void/db";
import type { SqliteSeedContext } from "void/seed";
import { assemblySessions, bills, chatRequests } from "../schema.ts";

/**
 * ローカルで管理画面の「AI チャット」（/admin/chats）を確かめるための見本の会話。
 * 質問と答えは画面を確かめるために書いたもので、実際の会話ではない（個人の情報も入れていない）。
 * - 2往復の会話（1つめは答えた、2つめは URL らしい文字と HTML らしい文字を含む質問。
 *   文字のまま出ることを確かめる）
 * - 上限で断った質問だけの会話
 * 議案は db/seed/sample-bills.ts の令和8年11月定例会の第1号。
 */
export const SAMPLE_CHAT_CONVERSATION_ID =
  "5a3c9e10-7b2d-4c8e-9f61-0d2e4b6a8c10";
const REFUSED_CONVERSATION_ID = "8e1f2a3b-4c5d-4e6f-8a7b-9c0d1e2f3a4b";

export async function seedSampleChats<TSchema extends Record<string, unknown>>(
  db: SqliteSeedContext<TSchema>["db"]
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
  await db.insert(chatRequests).values([
    {
      billId: bill.id,
      conversationId: SAMPLE_CHAT_CONVERSATION_ID,
      question: "【見本】この議案で、何が変わりますか？",
      answer:
        "【見本】この議案は、見本の事業の予算を増やすものです[出典1]。\n\n- 対象は県の事業です\n- 決まるのは、議会の議決のあとです",
      citedSources: "[1]",
      modelId: "claude-haiku-5-5",
      outcome: "answered",
      createdAt: "2026-12-10T01:00:00Z",
      finishedAt: "2026-12-10T01:00:04Z",
      durationMs: 4100,
      inputTokens: 5200,
      outputTokens: 180,
      estimatedCostMicroUsd: 610,
    },
    {
      billId: bill.id,
      conversationId: SAMPLE_CHAT_CONVERSATION_ID,
      question:
        "【見本】<b>太字</b> や https://example.com/sample のような文字も、そのまま文字として出ますか？",
      answer:
        "【見本】このサイトの解説には書かれていません。出典の資料で確かめてください[出典1]。",
      citedSources: "[1]",
      modelId: "claude-haiku-5-5",
      outcome: "answered",
      createdAt: "2026-12-10T01:02:00Z",
      finishedAt: "2026-12-10T01:02:03Z",
      durationMs: 3000,
      inputTokens: 5600,
      outputTokens: 90,
      estimatedCostMicroUsd: 610,
    },
    {
      billId: bill.id,
      conversationId: REFUSED_CONVERSATION_ID,
      question: "【見本】上限で断られた質問です。",
      modelId: "claude-haiku-5-5",
      outcome: "refused",
      errorKind: "session_hourly",
      createdAt: "2026-12-10T05:30:00Z",
      finishedAt: "2026-12-10T05:30:00Z",
      durationMs: 0,
    },
  ]);
}
