import { defineHandler } from "void";
import { db } from "void/db";
import { renderShareImageResponse } from "#src/features/share-images/server/share-image-response.ts";
import { loadThemeShareImageCard } from "#src/features/share-images/server/services/public-share-images.ts";

/**
 * テーマのページの共有用の画像（og:image）。
 * キャッシュは void.config.ts の routing.revalidate（"/og/*"）で決める。
 * ないテーマは 404。
 */
export const GET = defineHandler(async (c) => {
  const card = await loadThemeShareImageCard(
    db,
    c.req.param("themeSlug") ?? ""
  );
  if (!card) {
    return c.notFound();
  }
  return renderShareImageResponse(card, c.req.url);
});
