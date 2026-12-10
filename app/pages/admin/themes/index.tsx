import { Link } from "@void/react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import { ThemeCreateForm } from "#src/features/themes/client/components/theme-edit-form.tsx";
import type { Props } from "./index.server.ts";

export default function AdminThemesPage({
  shell,
  themes,
  nextSortOrder,
  featured,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="テーマ・注目の議案"
      description={
        <p>
          テーマは、利用者が関心のあることから議案を探すための分類です。議案への付け外しと、注目の議案の指定は、議案の画面で行います。
        </p>
      }
    >
      <section aria-labelledby="themes-heading" className="space-y-3">
        <h2 id="themes-heading" className="text-lg font-bold">
          テーマ（{themes.length}件）
        </h2>
        <p className="text-sm text-ink-muted">
          並び順のとおりに、トップとテーマの一覧に出ます。名前を押すと、名前・説明・並び順を直したり、テーマを消したりできます。
        </p>
        {themes.length === 0 ? (
          <p>テーマはまだありません。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className="py-2 pr-3">
                    並び順
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    名前
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    URL
                  </th>
                  <th scope="col" className="py-2">
                    付いている議案
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {themes.map((theme) => (
                  <tr key={theme.id}>
                    <td className="py-2 pr-3 tabular-nums">
                      {theme.sortOrder}
                    </td>
                    <td className="py-2 pr-3">
                      <Link
                        href={`/admin/themes/${theme.id}`}
                        className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4"
                      >
                        {theme.name}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">
                      <a
                        href={`/themes/${theme.slug}`}
                        className="text-primary underline underline-offset-4"
                      >
                        /themes/{theme.slug}
                      </a>
                    </td>
                    <td className="py-2">
                      {theme.bills.total}件（公開 {theme.bills.published}件）
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        aria-labelledby="theme-new-heading"
        className="space-y-3 rounded border border-line p-4"
      >
        <h2 id="theme-new-heading" className="text-lg font-bold">
          テーマを足す
        </h2>
        <ThemeCreateForm nextSortOrder={nextSortOrder} />
      </section>

      <section aria-labelledby="featured-heading" className="space-y-3">
        <h2 id="featured-heading" className="text-lg font-bold">
          注目の議案（{featured.length}件）
        </h2>
        <p className="text-sm text-ink-muted">
          公開している議案だけが、トップの「注目の議案」に、新しく指定した順に6件まで出ます。1件もなければ、トップにこの欄は出ません。指定と解除は、議案の画面の「テーマと注目」で行います。
        </p>
        {featured.length === 0 ? (
          <p>注目の議案はありません。</p>
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {featured.map((bill) => (
              <li
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm text-ink-muted">
                    {bill.sessionName} {bill.numberLabel}・指定{" "}
                    {formatJapanDateTime(bill.featuredAt, new Date(now))}
                  </p>
                  <Link
                    href={`/admin/bills/${bill.id}`}
                    className="font-bold text-primary underline underline-offset-4"
                  >
                    {bill.title}
                  </Link>
                </div>
                <PublishStatusBadge status={bill.publishStatus} />
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm">
          <Link
            href="/admin/bills?featured=1"
            className="text-primary underline underline-offset-4"
          >
            議案の一覧で、注目の議案だけを見る
          </Link>
        </p>
      </section>
    </AdminShell>
  );
}
