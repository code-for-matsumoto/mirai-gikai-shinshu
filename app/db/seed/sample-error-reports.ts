import type { SqliteSeedContext } from "void/seed";
import { errorReports } from "../schema.ts";

/**
 * ローカルで管理画面の「誤りの報告」を確かめるための見本。
 * 文章は画面を確かめるために書いたもので、実際の報告ではない（個人の情報も入れていない）。
 * - 未対応が2件（1件は、URL らしい文字と HTML らしい文字を含む。文字のまま出ることを確かめる）
 * - 対応済みが1件（メモつき）
 */
const PAGE = "/sessions/2026-11-regular/bills/governor-1";

export async function seedSampleErrorReports<
  TSchema extends Record<string, unknown>,
>(
  db: SqliteSeedContext<TSchema>["db"],
  actor: { id: string; name: string }
): Promise<void> {
  await db.insert(errorReports).values([
    {
      pagePath: PAGE,
      body: "【見本】「ふつう」の解説の2段落目で、補正の額のけたが違っているように見えます。\n根拠: https://example.com/sample-budget.pdf の3ページ",
      createdAt: "2026-12-09T01:15:00Z",
    },
    {
      pagePath: "/sessions/2026-09-regular/bills/governor-14",
      body: '【見本】<b>太字</b> や <a href="https://example.com">リンク</a> のような文字も、そのまま文字として出ます。',
      createdAt: "2026-12-10T08:40:00Z",
    },
    {
      pagePath: PAGE,
      body: "【見本】議決の日付が1日ずれているように見えます。",
      status: "resolved",
      createdAt: "2026-12-05T03:00:00Z",
      resolvedAt: "2026-12-06T02:00:00Z",
      resolvedByUserId: actor.id,
      resolvedByName: actor.name,
      adminNote: "県議会のページで確かめたところ、誤りではなかった。",
    },
  ]);
}
