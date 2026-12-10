import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadThemeSummaries } from "#src/features/themes/server/services/public-theme-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。テーマの追加・編集・削除と、
// 議案のテーマの付け外し・公開・非公開のときは、その action が revalidate で消す。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  return { themes: await loadThemeSummaries(db) };
});

const title = "テーマから探す";
const description =
  "子育て・医療・福祉・教育・交通・防災など、暮らしに関わるテーマから、長野県議会の議案を探せます。";

export const head = defineHead(() => {
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
