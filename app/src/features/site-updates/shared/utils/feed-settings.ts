import type { RouteUrl } from "void/routes";

/** 更新情報のフィードのパス（routes/feed.xml.ts）。 */
export const FEED_PATH = "/feed.xml" as RouteUrl;

/** フィードの名前。 */
export const FEED_TITLE_SUFFIX = "更新情報";

/** フィードに載せる項目の数。 */
export const FEED_ENTRY_LIMIT = 30;

/** トップの「最近の更新」に出す項目の数。 */
export const HOME_RECENT_UPDATE_LIMIT = 5;

/**
 * フィードと項目の id に使う `tag:` URI（RFC 4151）の、発行者と日付。
 * id は、サイトのドメインや URL が変わっても変えない（変えると、フィードリーダーに
 * 同じ更新が新しいものとしてもう一度出る）。そのため、リクエストのホストではなく、
 * 運営者（Code for Matsumoto）の Cloudflare のアカウントのサブドメインで固定する。
 * 一度公開したら変えない。
 */
const TAG_AUTHORITY = "code4matsumoto.workers.dev,2026";
const TAG_NAMESPACE = "mirai-gikai-shinshu";

/** `tag:code4matsumoto.workers.dev,2026:mirai-gikai-shinshu/<specific>` の形の id。 */
export function siteUpdateTag(specific: string): string {
  return `tag:${TAG_AUTHORITY}:${TAG_NAMESPACE}/${specific}`;
}

/** フィードそのものの id。 */
export const FEED_ID = siteUpdateTag("feed");

/** 項目がまだないときのフィードの更新時刻（fork した日）。描いた時刻にしない。 */
export const FEED_EPOCH = "2026-12-08T00:00:00Z";
