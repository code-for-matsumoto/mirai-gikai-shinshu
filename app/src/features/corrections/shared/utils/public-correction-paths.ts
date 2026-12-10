import type { RouteUrl } from "void/routes";
import { FEED_PATH } from "#src/features/site-updates/shared/utils/feed-settings.ts";

/**
 * 訂正の記録を足したときに、キャッシュを消す公開ページのパス。
 * 訂正の履歴のページと、訂正が載る更新情報（フィードとトップの「最近の更新」）。
 * 議案のページ（議案の「訂正」）は、議案が公開中なら getPublicPathsForBills で消す。
 */
export function getPublicPathsForCorrection(): RouteUrl[] {
  return ["/corrections", FEED_PATH, "/"];
}
