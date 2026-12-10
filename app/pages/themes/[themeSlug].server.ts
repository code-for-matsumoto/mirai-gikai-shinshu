import { HTTPException } from "hono/http-exception";
import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { themeShareImageCard } from "#src/features/share-images/shared/utils/share-image-cards.ts";
import {
  shareImageMeta,
  themeShareImagePath,
} from "#src/features/share-images/shared/utils/share-image-meta.ts";
import { loadThemePage } from "#src/features/themes/server/services/public-theme-pages.ts";
import { SITE_NAME } from "#src/lib/site.ts";

export type Props = InferProps<typeof loader>;

// 公開ページ。古いまま見えてよいのは5分まで。
export const revalidate = 300;

export const loader = defineHandler(async (c) => {
  const { themeSlug } = c.req.param() as PageParams<"/themes/[themeSlug]">;
  // ないテーマは 404。議案は、公開しているものだけを読む。
  const data = await loadThemePage(db, themeSlug, toJapanDate(new Date()));
  if (!data) {
    throw new HTTPException(404);
  }
  return data;
});

export const head = defineHead<Props>((_c, { theme }) => {
  const title = `${theme.name}に関わる議案`;
  const description =
    theme.description ||
    `長野県議会の議案のうち、「${theme.name}」に関わるものの一覧です。`;
  return {
    title,
    meta: [
      { name: "description", content: description },
      { property: "og:title", content: `${title} | ${SITE_NAME}` },
      { property: "og:description", content: description },
      ...shareImageMeta(
        themeShareImagePath(theme.slug),
        themeShareImageCard(theme)
      ),
    ],
  };
});
