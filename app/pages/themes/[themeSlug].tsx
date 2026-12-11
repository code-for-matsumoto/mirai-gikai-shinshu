import { Link } from "@void/react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { BillListRow } from "#src/features/bills/client/components/bill-list.tsx";
import { ThemeButtons } from "#src/features/themes/client/components/theme-list.tsx";
import type { Props } from "./[themeSlug].server.ts";

export default function ThemePage({ theme, bills, otherThemes }: Props) {
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: "テーマ", href: "/themes" },
            { label: theme.name },
          ]}
        />
        <div className="space-y-3">
          <p className="text-sm font-bold text-ink-muted">テーマ</p>
          <h1 className="text-2xl font-bold sm:text-title">
            {theme.name}に関わる議案
          </h1>
          {theme.description && (
            <p className="leading-relaxed">{theme.description}</p>
          )}
          <p className="text-sm leading-relaxed text-ink-muted">
            テーマは、このサイトの運営者が議案の内容を読んで付けています。1つの議案に、いくつかのテーマが付くことがあります。
          </p>
        </div>
      </div>

      <section aria-labelledby="theme-bills" className="space-y-2">
        <h2
          id="theme-bills"
          className="flex items-baseline gap-2 text-xl font-bold"
        >
          議案
          <span className="text-sm font-normal text-ink-muted">
            {bills.length}件
          </span>
        </h2>
        {bills.length === 0 ? (
          <p>
            このテーマの議案は、まだありません。
            <Link
              href="/sessions"
              className="text-primary underline underline-offset-4"
            >
              定例会・臨時会の一覧
            </Link>
            から探せます。
          </p>
        ) : (
          <ul className="space-y-3">
            {bills.map(({ session, bill }) => (
              <BillListRow
                key={`${session.slug}-${bill.slug}`}
                sessionSlug={session.slug}
                sessionName={session.name}
                bill={bill}
              />
            ))}
          </ul>
        )}
      </section>

      {otherThemes.length > 0 && (
        <section aria-labelledby="other-themes" className="space-y-3">
          <h2 id="other-themes" className="text-xl font-bold">
            ほかのテーマ
          </h2>
          <ThemeButtons themes={otherThemes} />
        </section>
      )}
    </div>
  );
}
