import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { loadPetitionPage } from "#src/features/petitions/server/services/public-petition-pages.ts";
import { PETITION_KIND_LABELS } from "#src/features/petitions/shared/utils/petition-labels.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { sessionSlug, petitionSlug } =
    c.req.param() as PageParams<"/sessions/[sessionSlug]/petitions/[petitionSlug]">;
  // 下書き・ないものは、公開ページ用の読み出しが null を返すので 404 になる。
  const data = await loadPetitionPage(db, sessionSlug, petitionSlug);
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { session, petition }) => {
  const title = `${petition.title}（${session.name} ${petition.numberLabel}）`;
  const description = `長野県議会 ${session.name}の${PETITION_KIND_LABELS[petition.kind]}（${petition.numberLabel}）「${petition.title}」の審査の結果。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
    ],
  };
});
