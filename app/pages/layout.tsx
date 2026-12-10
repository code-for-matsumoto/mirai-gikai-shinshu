import { Link } from "@void/react";
import type { ReactNode } from "react";
import {
  REPOSITORY_URL,
  SITE_NAME,
  UPSTREAM_REPOSITORY_URL,
} from "../src/lib/site";
import "../src/styles/globals.css";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <Link href="/" className="text-lg font-bold">
            {SITE_NAME}
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {children}
      </main>
      <footer className="border-t border-line bg-surface-muted">
        <div className="mx-auto max-w-3xl space-y-2 px-4 py-6 text-sm text-ink-muted">
          <p>
            このサイトは、Code for Matsumoto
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
      </footer>
    </div>
  );
}
