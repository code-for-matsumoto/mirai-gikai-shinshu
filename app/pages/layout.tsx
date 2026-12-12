import type { ReactNode } from "react";
import { SiteChat } from "#src/features/bill-chat/client/components/site-chat.tsx";
import { SiteFooter } from "#src/components/layout/site-footer.tsx";
import { SiteHeader } from "#src/components/layout/site-header.tsx";
import {
  MAIN_CONTENT_ID,
  SkipLink,
} from "#src/components/layout/skip-link.tsx";
// Noto Sans JP（可変フォント）。自分のサイトから配信する。指定は globals.css の --font-sans。
import "@fontsource-variable/noto-sans-jp/wght.css";
import "#src/styles/globals.css";

/*
 * ページの枠。本家と同じく、生成りの地の上に、角丸の白いヘッダーを浮かせ、
 * 本文は幅を絞った1列にする。幅 lg 以上では、列の外を少し濃い地（backdrop）にし、
 * 列に影を付けて浮かせる。AI チャットを出すページでは、幅 lg 以上で、本文の列を左に、
 * チャットを右の欄に並べる（本家と同じ2列。SiteChat と globals.css）。
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas lg:bg-backdrop">
      <SkipLink />
      <SiteHeader />
      {/* site-chat-offset: 幅の広い画面で AI チャットの欄があるとき、右を空けて左に寄せる（globals.css）。 */}
      <div className="site-chat-offset mx-auto flex w-full max-w-3xl flex-1 flex-col bg-canvas lg:mt-4 lg:shadow-lg">
        {/* tabIndex={-1} は、スキップリンクで移ったときにフォーカスを受けるため。 */}
        <main
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="w-full flex-1 px-4 pt-6 pb-14 focus:outline-none sm:px-8 sm:pt-8"
        >
          {children}
        </main>
        {/* 本家と同じく、フッターも本文の列の中に置く。 */}
        <SiteFooter />
      </div>
      {/*
       * AI チャット。本家と同じく、公開ページの画面の下に入力欄を浮かせる（管理画面・
       * プレビュー・AI インタビューのページと、LLM のキーがないときは出さない）。
       */}
      <SiteChat />
    </div>
  );
}
