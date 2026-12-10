import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { loadSessionList } from "#src/features/bills/server/services/public-bill-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async () => {
  return { sessions: await loadSessionList(db, toJapanDate(new Date())) };
});

const title = "定例会・臨時会の一覧";
const description =
  "長野県議会の定例会・臨時会の一覧。会期ごとに、提出された議案と議決の結果を見られます。";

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
