import type { ReactNode } from "react";
import { SiteFooter } from "#src/components/layout/site-footer.tsx";
import { SiteHeader } from "#src/components/layout/site-header.tsx";
import {
  MAIN_CONTENT_ID,
  SkipLink,
} from "#src/components/layout/skip-link.tsx";
import "#src/styles/globals.css";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <SiteHeader />
      {/* tabIndex={-1} は、スキップリンクで移ったときにフォーカスを受けるため。 */}
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 focus:outline-none"
      >
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
