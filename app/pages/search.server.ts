import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadSearchPage } from "#src/features/search/server/services/search-page.ts";
import { SEARCH_QUERY_PARAM } from "#src/features/search/shared/utils/search-query.ts";
import { loadThemeSummaries } from "#src/features/themes/server/services/public-theme-pages.ts";

export type Props = InferProps<typeof loader>;

// 検索のページはキャッシュしない（毎回 D1 で探す）。
// - 検索語ごとにエッジキャッシュへ載せると、検索語の入った URL が Cloudflare の
//   キャッシュに残る。検索語を外のサービスに残さないため
// - 語の組み合わせは限りがなく、同じ URL が繰り返し開かれることは少ない
// - 公開・非公開・解説の更新のあとに、検索語ごとのキャッシュは消せない
// そのため q は routing.revalidateQueryAllowlist に入れない。応答のヘッダー
// （Cache-Control: private, no-store と X-Robots-Tag: noindex）は
// middleware/03.search-headers.ts が付ける。Set-Cookie は付けない。
export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  // 検索語は、探すのに使うだけで、ログ・エラーの文言・DB には残さない。
  const [search, themes] = await Promise.all([
    loadSearchPage(
      db,
      c.req.queries(SEARCH_QUERY_PARAM),
      toJapanDate(new Date())
    ),
    loadThemeSummaries(db),
  ]);
  return { ...search, themes };
});

export const head = defineHead<Props>((_c, { query }) => ({
  title: query ? `「${query}」の検索結果` : "議案を探す",
  meta: [
    {
      name: "description",
      content: "長野県議会の議案を、件名と、このサイトの解説から探せます。",
    },
    // 検索の結果のページは、検索エンジンに載せない。
    { name: "robots", content: "noindex" },
  ],
}));
