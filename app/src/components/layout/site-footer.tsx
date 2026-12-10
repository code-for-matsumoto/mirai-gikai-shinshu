import { Link } from "@void/react";
import {
  OPERATOR_NAME,
  REPOSITORY_URL,
  UPSTREAM_REPOSITORY_URL,
} from "#src/lib/site.ts";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface-muted">
      <div className="mx-auto max-w-3xl space-y-2 px-4 py-6 text-sm text-ink-muted">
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
        <p>
          <Link className="underline" href="/about">
            このサイトについて
          </Link>
        </p>
      </div>
    </footer>
  );
}
