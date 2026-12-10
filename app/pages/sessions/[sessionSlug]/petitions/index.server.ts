import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadPetitionListPage } from "#src/features/petitions/server/services/public-petition-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/petitions">;
  // 会期がないか、公開した請願・陳情がなければ 404 にする。
  const data = await loadPetitionListPage(db, sessionSlug);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session }) => {
  const title = `${session.name}の請願・陳情`;
  const description = `長野県議会 ${session.name}に付託された請願・陳情の一覧。受理番号・件名・審査の結果をまとめています。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
