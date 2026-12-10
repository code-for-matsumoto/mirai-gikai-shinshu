import { Link } from "@void/react";
import { SITE_NAME } from "#src/lib/site.ts";

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto max-w-3xl px-4 py-4">
        <Link href="/" className="text-lg font-bold">
          {SITE_NAME}
        </Link>
      </div>
    </header>
  );
}
