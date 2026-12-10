import { Link } from "@void/react";
import { LOGO_MARK_PATH, SITE_NAME } from "#src/lib/site.ts";

const NAV_ITEMS = [
  { href: "/sessions", label: "定例会" },
  { href: "/themes", label: "テーマ" },
  { href: "/search", label: "検索" },
  { href: "/members", label: "議員・会派" },
  { href: "/glossary", label: "用語集" },
  { href: "/about", label: "このサイトについて" },
] as const;

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      {/*
       * スマホの幅では、サイト名の行の下に案内を並べる（幅390で2行）。
       * 案内は、押しやすいよう高さのあるボタンの形にし、行の幅いっぱいに広げる。
       * 幅 sm 以上では、サイト名の右に、文字のリンクとして並べる。
       */}
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 self-start whitespace-nowrap text-lg font-bold sm:self-auto"
        >
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={32} height={32} />
          {SITE_NAME}
        </Link>
        <nav aria-label="サイト内の案内">
          <ul className="flex flex-wrap gap-1.5 text-sm sm:justify-end sm:gap-x-4 sm:gap-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href} className="grow sm:grow-0">
                <Link
                  href={item.href}
                  className="flex min-h-10 items-center justify-center rounded-md bg-surface-muted px-3 text-primary underline-offset-4 hover:underline sm:inline sm:min-h-0 sm:rounded-none sm:bg-transparent sm:px-0"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
