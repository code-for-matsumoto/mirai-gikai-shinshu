import { routeUrl } from "void/routes";
import {
  SHARE_IMAGE_SIZE,
  type ShareImageCard,
} from "../types/share-image-card.ts";

/*
 * 共有用の画像の URL と、ページの head に付けるメタタグ。
 * 画像の URL には、ページと同じ slug だけを入れる（件名は入れない）。
 * URL は相対パスで書く。Void が、リクエストの URL から絶対 URL にする
 * （ステージングと本番で、それぞれの URL になる）。
 */

/** 会期のページの画像（`/og/sessions/2026-11-regular`）。 */
export function sessionShareImagePath(sessionSlug: string) {
  return routeUrl("/og/sessions/[sessionSlug]", { params: { sessionSlug } });
}

/** 議案のページの画像（`/og/sessions/2026-11-regular/bills/governor-1`）。 */
export function billShareImagePath(sessionSlug: string, billSlug: string) {
  return routeUrl("/og/sessions/[sessionSlug]/bills/[billSlug]", {
    params: { sessionSlug, billSlug },
  });
}

/** テーマのページの画像（`/og/themes/childcare`）。 */
export function themeShareImagePath(themeSlug: string) {
  return routeUrl("/og/themes/[themeSlug]", { params: { themeSlug } });
}

/** 画像の代わりの文。画像では省略した件名も、ここには全部入れる。 */
export function shareImageAlt(card: ShareImageCard): string {
  return `${card.eyebrow}「${card.title}」`;
}

/** ページの head の meta に足す。og:image ほかを、サイト共通の画像から差し替える。 */
export function shareImageMeta(path: string, card: ShareImageCard) {
  return [
    { property: "og:image", content: path },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:width", content: String(SHARE_IMAGE_SIZE.width) },
    { property: "og:image:height", content: String(SHARE_IMAGE_SIZE.height) },
    { property: "og:image:alt", content: shareImageAlt(card) },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
