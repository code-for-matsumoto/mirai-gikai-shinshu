import { defineHandler } from "void";
import { db } from "void/db";
import { toJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { renderShareImageResponse } from "#src/features/share-images/server/share-image-response.ts";
import { loadBillShareImageCard } from "#src/features/share-images/server/services/public-share-images.ts";

/**
 * 議案のページの共有用の画像（og:image）。
 * キャッシュは void.config.ts の routing.revalidate（"/og/*"）で決める。
 * 下書きの議案・ない議案は 404。
 */
export const GET = defineHandler(async (c) => {
  const card = await loadBillShareImageCard(
    db,
    c.req.param("sessionSlug") ?? "",
    c.req.param("billSlug") ?? "",
    toJapanDate(new Date())
  );
  if (!card) {
    return c.notFound();
  }
  return renderShareImageResponse(card, c.req.url);
});
