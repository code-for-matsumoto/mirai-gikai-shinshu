import { Link } from "@void/react";
import type { Href } from "void/routes";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { ErrorReportList } from "#src/features/error-reports/client/components/error-report-list.tsx";
import { RESOLVED_REPORT_RETENTION_DAYS } from "#src/features/error-reports/shared/utils/error-report-settings.ts";
import {
  type ErrorReportFilter,
  errorReportListHref,
} from "#src/features/error-reports/shared/utils/error-report-query.ts";
import type { Props } from "./index.server.ts";

const TAB_CLASS =
  "inline-flex min-h-11 items-center rounded border px-3 text-sm aria-[current=page]:border-primary aria-[current=page]:font-bold aria-[current=page]:text-primary border-line-strong";

const TABS: { value: ErrorReportFilter; label: string }[] = [
  { value: "open", label: "未対応" },
  { value: "resolved", label: "対応済み" },
  { value: "all", label: "すべて" },
];

export default function AdminErrorReportsPage({
  shell,
  filter,
  page,
  pages,
  total,
  reports,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="誤りの報告"
      description={
        <p>
          公開ページの「誤りを知らせる」から届いた報告です。送った人の名前・連絡先・IP
          アドレスは受け取っていません。確かめ方は
          docs/shinshu/corrections-procedure.md
          の手順に従います。対応済みにした報告は、
          {RESOLVED_REPORT_RETENTION_DAYS}
          日たつと消えます。
        </p>
      }
    >
      <nav aria-label="誤りの報告の絞り込み" className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={errorReportListHref({ status: tab.value }) as Href}
            className={TAB_CLASS}
            aria-current={filter === tab.value ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-ink-muted">
        {total}件（{page} / {pages}ページ）
      </p>
      <ErrorReportList
        reports={reports}
        now={new Date(now)}
        emptyText={
          filter === "open"
            ? "未対応の報告はありません。"
            : "報告はありません。"
        }
      />
      {pages > 1 && (
        <nav aria-label="ページ" className="flex flex-wrap gap-2">
          {page > 1 && (
            <Link
              href={
                errorReportListHref({ status: filter, page: page - 1 }) as Href
              }
              className={buttonClassName()}
            >
              新しい報告へ
            </Link>
          )}
          {page < pages && (
            <Link
              href={
                errorReportListHref({ status: filter, page: page + 1 }) as Href
              }
              className={buttonClassName()}
            >
              古い報告へ
            </Link>
          )}
        </nav>
      )}
    </AdminShell>
  );
}
