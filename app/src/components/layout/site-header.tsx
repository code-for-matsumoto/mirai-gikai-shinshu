import { Link } from "@void/react";
import { LOGO_MARK_PATH, SITE_NAME } from "#src/lib/site.ts";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          {/* サイト名を文字で並べているので、マークは読み上げない。 */}
          <img src={LOGO_MARK_PATH} alt="" width={32} height={32} />
          {SITE_NAME}
        </Link>
        <nav aria-label="サイト内の案内">
          <Link
            href="/about"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            このサイトについて
          </Link>
        </nav>
      </div>
    </header>
  );
}
