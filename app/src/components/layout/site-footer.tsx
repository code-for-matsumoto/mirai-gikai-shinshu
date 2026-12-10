import { Link } from "@void/react";
import { POLICY_DOCUMENTS } from "#src/features/site-policies/shared/data/policy-documents.ts";
import { FEED_PATH } from "#src/features/site-updates/shared/utils/feed-settings.ts";
import {
  OPERATOR_NAME,
  REPOSITORY_URL,
  UPSTREAM_REPOSITORY_URL,
} from "#src/lib/site.ts";

const linkClass = "inline-block py-1 underline underline-offset-4";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface-muted">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 text-sm text-ink-muted">
        {/* スマホの幅では2列に並べ、PC の幅では1行に流す。 */}
        <nav aria-label="フッターの案内">
          <ul className="grid grid-cols-2 gap-x-4 sm:flex sm:flex-wrap sm:gap-x-5">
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
        <div className="space-y-2 border-t border-line pt-4">
          <p>
            このサイトは、{OPERATOR_NAME}{" "}
            の有志が運営する非公式サイトです。長野県・長野県議会の公式サイトではありません。
          </p>
          <p>政党チームみらいが運営しているものではありません。</p>
          <p>
            <a className="underline" href={UPSTREAM_REPOSITORY_URL}>
              みらい議会（team-mirai/mirai-gikai）
            </a>
            を改変して作っています。ソースコードは AGPL-3.0 で
            <a className="underline" href={REPOSITORY_URL}>
              GitHub に公開
            </a>
            しています。
          </p>
        </div>
      </div>
    </footer>
  );
}
