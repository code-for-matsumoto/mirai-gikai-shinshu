import { defineHandler } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { renderShareImageResponse } from "#src/features/share-images/server/share-image-response.ts";
import { loadSessionShareImageCard } from "#src/features/share-images/server/services/public-share-images.ts";

/**
 * 会期のページの共有用の画像（og:image）。
 * キャッシュは void.config.ts の routing.revalidate（"/og/*"）で決める。
 * ない会期・公開した議案がない会期は 404。
 */
export const GET = defineHandler(async (c) => {
  const card = await loadSessionShareImageCard(
    db,
    c.req.param("sessionSlug") ?? "",
    toJapanDate(new Date())
  );
  if (!card) {
    return c.notFound();
  }
  return renderShareImageResponse(card, c.req.url);
});
