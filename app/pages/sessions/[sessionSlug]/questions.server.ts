import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadQuestionNoticeListPage } from "#src/features/question-notices/server/services/public-question-notice-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/questions">;
  // 会期がないか、公開している発言通告の版がなければ 404 にする。
  const data = await loadQuestionNoticeListPage(db, sessionSlug);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session }) => {
  const title = `${session.name}の発言通告`;
  const description = `長野県議会 ${session.name}の本会議で、どの議員が、いつ、何を質問するか（発言通告）を日ごとにまとめています。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
