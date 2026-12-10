/**
 * 更新情報（フィード `/feed.xml` と、トップの「最近の更新」）の1件。
 * 公開したものだけから作る（src/features/site-updates/server/services/site-updates.ts）。
 */

/**
 * 更新の種類。
 * - explanation_published: 解説を公開した（非公開に戻したあと、もう一度公開したときも）
 * - explanation_updated: 公開中の解説を更新した
 * - bills_published: 議案を公開した（会期と日ごとに1件にまとめる）
 * - bill_results: 議決結果が出た（会期と議決日ごとに1件にまとめる）
 * - correction: 訂正の記録を足した
 */
export const SITE_UPDATE_KINDS = [
  "explanation_published",
  "explanation_updated",
  "bills_published",
  "bill_results",
  "correction",
] as const;
export type SiteUpdateKind = (typeof SITE_UPDATE_KINDS)[number];

export type SiteUpdate = {
  /** フィードの項目の id（`tag:` URI）。URL や DB の作り直しで変わらない値から作る。 */
  id: string;
  kind: SiteUpdateKind;
  title: string;
  /** 要約（文字だけ）。解説は要約まで。本文の全文と、県の文書の文は入れない。 */
  summary: string;
  /** 項目のページのパス（`/sessions/2026-11-regular/bills/governor-1`）。 */
  path: string;
  /** 実際に更新した時刻（DB の `2026-12-10T08:00:00Z` の形の UTC）。 */
  updatedAt: string;
};
