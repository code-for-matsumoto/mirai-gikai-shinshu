import type { ReactNode } from "react";
import { SiteFooter } from "#src/components/layout/site-footer.tsx";
import { SiteHeader } from "#src/components/layout/site-header.tsx";
import "#src/styles/globals.css";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
