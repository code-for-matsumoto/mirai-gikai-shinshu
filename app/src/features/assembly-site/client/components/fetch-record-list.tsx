import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { FetchRecordView } from "../../shared/utils/import-views.ts";

const OUTCOME_STYLES: Record<FetchRecordView["outcome"], string> = {
  succeeded: "border-line-strong text-ink",
  unreadable: "border-danger text-danger",
  fetch_failed: "border-danger text-danger",
  import_failed: "border-danger text-danger",
};

/** 県議会サイトの取得記録（新しい順）。読めなかったときは理由も出す。 */
export function FetchRecordList({
  records,
  now,
  problemsOnly,
}: {
  records: FetchRecordView[];
  now: Date;
  problemsOnly: boolean;
}) {
  if (records.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4">
        {problemsOnly
          ? "失敗した取得の記録はありません。"
          : "取得の記録はまだありません。"}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {records.map((record) => (
        <li key={record.id} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={`rounded border px-2 py-0.5 text-sm font-bold ${OUTCOME_STYLES[record.outcome]}`}
            >
              {record.outcomeLabel}
            </span>
            <span className="text-sm">
              {formatJapanDateTime(record.fetchedAt, now)}
            </span>
            <span className="text-sm">{record.pageKindLabel}</span>
            {record.httpStatus !== null && record.httpStatus !== 200 && (
              <span className="text-sm text-ink-muted">
                HTTP {record.httpStatus}
              </span>
            )}
            {record.changed === false && (
              <span className="text-sm text-ink-muted">前回から変わらず</span>
            )}
          </div>
          {record.summaryText && (
            <p className="text-sm">{record.summaryText}</p>
          )}
          {record.error && (
            <p className="text-sm break-all text-danger">
              理由: {record.error}
            </p>
          )}
          <p className="text-sm">
            <ExternalLink href={record.url}>{record.url}</ExternalLink>
          </p>
        </li>
      ))}
    </ul>
  );
}
