import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadBudgetSummaries } from "#src/features/budgets/server/services/public-budget-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。当初予算の公開・更新・非公開のときは、
// その action が revalidate で消す。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  return { budgets: await loadBudgetSummaries(db) };
});

const title = "当初予算";
const description =
  "長野県の一般会計の当初予算を、年度ごとに、何にいくら使うのかが分かる形でまとめています。";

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
