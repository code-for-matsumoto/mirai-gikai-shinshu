import { Link } from "@void/react";
import { POLICY_DOCUMENTS } from "#src/features/site-policies/shared/data/policy-documents.ts";
import { FEED_PATH } from "#src/features/site-updates/shared/utils/feed-settings.ts";
import {
  LOGO_MARK_PATH,
  OPERATOR_NAME,
  REPOSITORY_URL,
  SITE_NAME,
  UPSTREAM_REPOSITORY_URL,
} from "#src/lib/site.ts";

const linkClass =
  "inline-flex min-h-8 items-center underline underline-offset-4 hover:text-primary";

/*
 * フッター。本家と同じく、色の付いた面に、サイトの印・案内・注意書きを中央にそろえて置く。
 * 本家の青緑ではなく、藍のごく薄い面（bg-brand-soft-gradient）にする。
 */
export function SiteFooter() {
  return (
    <footer className="bg-brand-soft-gradient text-ink">
      {/* 画面の下に浮かせた AI チャットの入力欄が、フッターの終わりを隠さないよう余白を足す。 */}
      <div className="site-chat-offset mx-auto max-w-3xl space-y-6 px-6 pt-12 pb-16 text-center text-sm [html:has(#site-chat-bar)_&]:pb-32">
        <Link
          href="/"
          className="mx-auto flex w-fit items-center gap-2 text-lg font-bold"
        >
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={36} height={36} />
          {SITE_NAME}
        </Link>
        <nav aria-label="フッターの案内">
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 font-bold">
            <li>
              <Link className={linkClass} href="/about">
                このサイトについて
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/glossary">
                議会の用語集
              </Link>
            </li>
            {POLICY_DOCUMENTS.map((document) => (
              <li key={document.path}>
                <Link className={linkClass} href={document.path}>
                  {document.title}
                </Link>
              </li>
            ))}
            <li>
              {/* フィードはページではないので、Link ではなく a で開く。 */}
              <a className={linkClass} href={FEED_PATH}>
                更新情報（RSS）
              </a>
            </li>
          </ul>
        </nav>
        <div className="space-y-2 leading-relaxed text-ink-muted">
          <p>
            このサイトは、{OPERATOR_NAME}{" "}
            の有志が運営する非公式サイトです。長野県・長野県議会の公式サイトではありません。
          </p>
          <p>政党チームみらいが運営しているものではありません。</p>
          <p>
            <a
              className="underline underline-offset-4"
              href={UPSTREAM_REPOSITORY_URL}
            >
              みらい議会（team-mirai/mirai-gikai）
            </a>
            を改変して作っています。ソースコードは AGPL-3.0 で
            <a className="underline underline-offset-4" href={REPOSITORY_URL}>
              GitHub に公開
            </a>
            しています。
          </p>
        </div>
      </div>
    </footer>
  );
}
