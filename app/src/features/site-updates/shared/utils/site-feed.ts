import {
  OPERATOR_NAME,
  REPOSITORY_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
} from "#src/lib/site.ts";
import type { SiteUpdate } from "../types/site-update.ts";
import { renderAtomFeed } from "./atom-feed.ts";
import {
  FEED_EPOCH,
  FEED_ID,
  FEED_PATH,
  FEED_TITLE_SUFFIX,
} from "./feed-settings.ts";

/** フィードの Content-Type。 */
export const FEED_CONTENT_TYPE = "application/atom+xml; charset=utf-8";

/**
 * 更新情報から、サイトのフィード（Atom）の XML を作る。
 * origin はリクエストの origin（`https://example.com`）。リンクを絶対 URL にするのに使う。
 * 項目の id とフィードの id は origin によらない（feed-settings.ts）。
 */
export function renderSiteFeed(updates: SiteUpdate[], origin: string): string {
  const url = (path: string) => new URL(path, origin).toString();
  return renderAtomFeed({
    id: FEED_ID,
    title: `${SITE_NAME} ${FEED_TITLE_SUFFIX}`,
    subtitle: SITE_DESCRIPTION,
    fallbackUpdated: FEED_EPOCH,
    selfUrl: url(FEED_PATH),
    siteUrl: url("/"),
    iconUrl: url("/apple-touch-icon.png"),
    author: { name: OPERATOR_NAME, uri: REPOSITORY_URL },
    entries: updates.map((update) => ({
      id: update.id,
      title: update.title,
      updated: update.updatedAt,
      url: url(update.path),
      summary: update.summary,
    })),
  });
}
