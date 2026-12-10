import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import type { ReactNode } from "react";

/** 県議会サイトなど、外のページへのリンク。新しいタブで開くことを読み上げで伝える。 */
export function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 break-all text-primary underline underline-offset-4"
    >
      {children}
      <ExternalLinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">（新しいタブで開く）</span>
    </a>
  );
}
