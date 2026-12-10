import { Link } from "@void/react";
import { ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";

type Crumb = {
  label: string;
  /** 省くと、いまのページとして文字だけを出す。 */
  href?: ComponentProps<typeof Link>["href"];
};

/** パンくずリスト。最後の項目は、いまのページ（aria-current="page"）。 */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="パンくずリスト" className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-ink-muted">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-1">
            {index > 0 && (
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
            )}
            {item.href ? (
              <Link
                href={item.href}
                className="text-primary underline underline-offset-4"
              >
                {item.label}
              </Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
