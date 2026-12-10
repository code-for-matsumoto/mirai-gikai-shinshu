import { defineMiddleware } from "void";
import { isSearchPath } from "#src/features/search/shared/utils/search-query.ts";

/**
 * 検索のページ（/search）の応答に、次のヘッダーを付ける。
 * - キャッシュしない（Cache-Control: private, no-store）。検索語の入った URL の応答を、
 *   エッジや途中のキャッシュに残さない
 * - 検索エンジンに出さない（X-Robots-Tag）
 */
export default defineMiddleware(async (c, next) => {
  await next();
  if (isSearchPath(c.req.path)) {
    c.res.headers.set("Cache-Control", "private, no-store");
    c.res.headers.set("X-Robots-Tag", "noindex");
  }
});
