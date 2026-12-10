import { renderOgImage } from "void/image";
import type { ShareImageCard } from "../shared/types/share-image-card.ts";
import { shareImageTemplate } from "./share-image-template.ts";

/*
 * 共有用の画像の応答を作る。
 *
 * 画像は void/image が Cloudflare の Browser Run（ローカルでは手元の Chromium）で
 * 描く。Workers Free では、Browser Run は「10秒に1回・1日10分」までなので、
 * 描いた画像はエッジキャッシュ（void.config.ts の routing.revalidate の
 * "/og/*"）に載せ、同じ画像を何度も描かない。
 *
 * 上限に当たったときなど、描けなかったときは、サイト共通の画像（/ogp.png）へ
 * 転送する。その応答はキャッシュさせない（次の取得で、もう一度描く）。
 */

/** ブラウザと SNS の取得に、1日は同じ画像を使ってよいと伝える。 */
const CACHE_CONTROL = "public, max-age=86400";

/** 描けなかったときに代わりに返す、サイト共通の画像。 */
export const FALLBACK_SHARE_IMAGE_PATH = "/ogp.png";

/** Browser Run が使える日本語のフォント（入っているもの）。手元では sans-serif になる。 */
const FONT_FAMILY = ["Noto Sans CJK JP", "sans-serif"] as const;

export async function renderShareImageResponse(
  card: ShareImageCard,
  requestUrl: string
): Promise<Response> {
  try {
    const png = await renderOgImage(shareImageTemplate(card), {
      lang: "ja",
      font: [...FONT_FAMILY],
    });
    return new Response(png, {
      headers: {
        "content-type": "image/png",
        "cache-control": CACHE_CONTROL,
      },
    });
  } catch (error) {
    // 件名などの中身は出さず、原因だけを残す。
    console.error(
      "共有用の画像を描けなかったので、サイト共通の画像へ転送する",
      error instanceof Error ? error.message : error
    );
    return new Response(null, {
      status: 302,
      headers: {
        location: new URL(FALLBACK_SHARE_IMAGE_PATH, requestUrl).href,
        "cache-control": "no-store",
      },
    });
  }
}
