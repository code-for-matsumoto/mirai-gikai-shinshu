import { defineConfig } from "void/config";
import { CLOUDFLARE_ACCOUNT_ID } from "./src/lib/cloudflare-account.ts";
import { resolveDeployTarget, WORKER_NAMES } from "./src/lib/deploy-target.ts";
import {
  FEED_PATH,
  FEED_TITLE_SUFFIX,
} from "./src/features/site-updates/shared/utils/feed-settings.ts";
import { buildFontWaitScript } from "./src/lib/font-loading.ts";
import { LOGO_MARK_PATH, SITE_DESCRIPTION, SITE_NAME } from "./src/lib/site.ts";

// デプロイ先は、scripts/run-with-target.ts が DEPLOY_TARGET で渡す。
// `void deploy` を直接実行すると、リソースの ID の記録（deploy/*.lock.json）を
// 読まないまま新しい DB を作ってしまうので、止める。
if (process.argv.includes("deploy") && !process.env.DEPLOY_TARGET) {
  throw new Error(
    "デプロイは pnpm deploy:staging か pnpm deploy:production で行う"
  );
}
const deployTarget = resolveDeployTarget(process.env.DEPLOY_TARGET);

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
    // フォントが届くまで、ページを出さずに待つ（src/lib/font-loading.ts）。
    script: [{ innerHTML: buildFontWaitScript() }],
    link: [
      { rel: "icon", href: LOGO_MARK_PATH, type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      // 更新情報のフィード（routes/feed.xml.ts）。フィードリーダーがページから見つけるため。
      {
        rel: "alternate",
        type: "application/atom+xml",
        title: `${SITE_NAME} ${FEED_TITLE_SUFFIX}`,
        href: FEED_PATH,
      },
    ],
  },
  routing: {
    typedRoutes: true,
    // 管理画面はキャッシュしない。公開ページは *.server.ts で個別に指定する。
    revalidate: {
      "/admin": 0,
      "/admin/*": 0,
      // 共有用の画像（routes/og/）。描くのに Browser Run を使い、無料枠の回数が
      // 少ないので、1日はキャッシュから返す。件名を直したときは、ページと一緒に
      // revalidate({ paths }) で画像の URL も消す。
      "/og/*": 86400,
      // 更新情報のフィード（routes/feed.xml.ts）。公開ページと同じく、古いまま見えてよいのは
      // 5分まで。公開・更新のときは、その action が revalidate({ paths }) で消す。
      "/feed.xml": 300,
    },
    // キャッシュの鍵に入れるクエリ。ほかのクエリは鍵から外れる（同じページを返す）。
    // 会期のページの議案の絞り込み（src/features/bills/shared/utils/bill-list-filter.ts）。
    revalidateQueryAllowlist: {
      "/sessions/*": ["kind", "result"],
    },
    headers: {
      // フォントのファイル（Noto Sans JP。文字の範囲ごとに分かれていて、1ページで
      // 30個ほどを読む）を、ブラウザに長く持たせる。指定しないと、ページを開くたびに
      // 1個ずつ「変わっていないか」を問い合わせる（Void が長く持たせるのは
      // JavaScript だけ）。ファイル名に中身のハッシュが入るので、中身が変われば
      // URL も変わる。CSS には付けない（404 にも同じヘッダーが付くので、デプロイの
      // 途中で取り損ねたときに、見た目が崩れたまま残るのを避ける。フォントは、
      // 取り損ねても端末のフォントで表示される）。
      "/assets/*.woff2": ["Cache-Control: public, max-age=31536000, immutable"],
    },
  },
  worker: {
    compatibility_date: "2026-03-24",
  },
  cloudflare: {
    // Code for Matsumoto のアカウント。
    account_id: CLOUDFLARE_ACCOUNT_ID,
    name: WORKER_NAMES[deployTarget],
    // 公開のしかた（workers.dev で公開・版ごとの URL・ルートなし）を、ここに
    // 書いておく。書かないと、Void は前のデプロイの記録から引き継ごうとし、
    // `void secret put` のあと（記録のない版ができる）のデプロイが止まる。
    // 独自ドメインを付けるときは、ここの routes に足す。
    workers_dev: true,
    preview_urls: true,
    routes: [],
  },
});
