import { Link } from "@void/react";
import { NotebookPen } from "lucide-react";
import type { Href } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { ErrorReportStatus } from "../../shared/types/error-report-values.ts";
import { ErrorReportStatusBadge } from "./error-report-status-badge.tsx";

export type ErrorReportListItem = {
  id: number;
  pagePath: string;
  /** 本文の頭（文字のまま出す。リンクにしない）。 */
  excerpt: string;
  status: ErrorReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  hasNote: boolean;
};

/**
 * 誤りの報告の一覧（新しい順）。本文は、HTML として読ませず文字のまま出し、
 * URL らしい文字もリンクにしない（知らないサイトへ管理者を誘導されないため）。
 */
export function ErrorReportList({
  reports,
  now,
  emptyText,
}: {
  reports: ErrorReportListItem[];
  now: Date;
  emptyText: string;
}) {
  if (reports.length === 0) {
    return <p className="rounded bg-surface-muted p-4">{emptyText}</p>;
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {reports.map((report) => (
        <li key={report.id} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              href={`/admin/error-reports/${report.id}` as Href}
              className="font-bold text-primary underline underline-offset-4"
            >
              報告 #{report.id}
            </Link>
            <ErrorReportStatusBadge status={report.status} />
            <span className="text-sm text-ink-muted">
              <time dateTime={report.createdAt}>
                {formatJapanDateTime(report.createdAt, now)}
              </time>
              に受付
            </span>
            {report.hasNote && (
              <span className="inline-flex items-center gap-1 text-sm text-ink-muted">
                <NotebookPen aria-hidden="true" className="size-4" />
                メモあり
              </span>
            )}
          </div>
          <p className="text-sm break-all text-ink-muted">{report.pagePath}</p>
          <p className="break-words">{report.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}
