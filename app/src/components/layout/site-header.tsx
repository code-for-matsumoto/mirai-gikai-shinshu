import { Link } from "@void/react";
import { LOGO_MARK_PATH, SITE_NAME } from "#src/lib/site.ts";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
        {/* スマホの幅では、サイト名を折り返さず、案内のリンクのほうを折り返す。 */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap text-lg font-bold"
        >
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={32} height={32} />
          {SITE_NAME}
        </Link>
        <nav aria-label="サイト内の案内">
          <ul className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm">
            <li>
              <Link
                href="/sessions"
                className="text-primary underline-offset-4 hover:underline"
              >
                定例会
              </Link>
            </li>
            <li>
              <Link
                href="/members"
                className="text-primary underline-offset-4 hover:underline"
              >
                議員・会派
              </Link>
            </li>
            <li>
              <Link
                href="/glossary"
                className="text-primary underline-offset-4 hover:underline"
              >
                用語集
              </Link>
            </li>
            <li>
              <Link
                href="/about"
                className="text-primary underline-offset-4 hover:underline"
              >
                このサイトについて
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
