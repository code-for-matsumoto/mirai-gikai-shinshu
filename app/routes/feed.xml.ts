import { defineHandler } from "void";
import { db } from "void/db";
import { loadSiteUpdates } from "#src/features/site-updates/server/services/site-updates.ts";
import { FEED_ENTRY_LIMIT } from "#src/features/site-updates/shared/utils/feed-settings.ts";
import {
  FEED_CONTENT_TYPE,
  renderSiteFeed,
} from "#src/features/site-updates/shared/utils/site-feed.ts";

/**
 * 更新情報のフィード（Atom）。公開した解説・議案・議決結果と、訂正の記録。
 * キャッシュは void.config.ts の routing.revalidate（"/feed.xml"）で決める。
 * 公開・更新・非公開・議決結果の反映・訂正の追加のときに、その action が消す。
 */
export const GET = defineHandler(async (c) => {
  const updates = await loadSiteUpdates(db, FEED_ENTRY_LIMIT);
  return c.body(renderSiteFeed(updates, new URL(c.req.url).origin), 200, {
    "Content-Type": FEED_CONTENT_TYPE,
  });
});
