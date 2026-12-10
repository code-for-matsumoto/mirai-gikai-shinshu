import { defineMiddleware } from "void";
import { isPreviewPath } from "#src/features/bill-explanations/shared/utils/preview-path.ts";

/**
 * プレビューのページ（/preview/）の応答に、次のヘッダーを付ける。
 * - キャッシュしない（Cache-Control: private, no-store）。ブラウザや途中の
 *   キャッシュにも残さない
 * - 検索エンジンに出さない（X-Robots-Tag）
 * - ページから外へのリンクをたどったときに、トークンの入った URL を
 *   Referer で送らない（Referrer-Policy）
 */
export default defineMiddleware(async (c, next) => {
  await next();
  if (isPreviewPath(c.req.path)) {
    c.res.headers.set("Cache-Control", "private, no-store");
    c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
    c.res.headers.set("Referrer-Policy", "no-referrer");
  }
});
