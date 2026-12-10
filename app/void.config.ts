import { defineConfig } from "void/config";
import { LOGO_MARK_PATH, SITE_DESCRIPTION, SITE_NAME } from "./src/lib/site.ts";

export default defineConfig({
  head: {
    titleTemplate: `%s | ${SITE_NAME}`,
    htmlAttrs: { lang: "ja" },
    meta: [
      { charset: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "description", content: SITE_DESCRIPTION },
      // globals.css の --color-primary と合わせる。
      { name: "theme-color", content: "#274c8f" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "ja_JP" },
      { property: "og:title", content: SITE_NAME },
      { property: "og:description", content: SITE_DESCRIPTION },
      // 相対パスで書くと、Void がリクエストの URL から絶対 URL にする。
      { property: "og:image", content: "/ogp.png" },
      { name: "twitter:card", content: "summary_large_image" },
      // 準備中の間は、検索エンジンに載せない。公開するときに外す。
      { name: "robots", content: "noindex" },
    ],
    link: [
      { rel: "icon", href: LOGO_MARK_PATH, type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  },
  routing: {
    typedRoutes: true,
    // 管理画面はキャッシュしない。公開ページは *.server.ts で個別に指定する。
    revalidate: {
      "/admin": 0,
      "/admin/*": 0,
    },
  },
  worker: {
    compatibility_date: "2026-03-24",
  },
});
