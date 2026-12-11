import { Link } from "@void/react";
import type { StatusCount } from "../../server/services/public-bill-pages.ts";
import { BILL_STATUS_LABELS } from "../../shared/utils/bill-status.ts";
import { sessionFilterHref } from "../../shared/utils/public-paths.ts";
import { BillStatusIcon } from "./bill-status-badge.tsx";

/**
 * 会期の議案の、いまの状況ごとの件数。
 * 各項目は、その状況で絞り込んだ会期のページへのリンク。
 */
export function StatusBreakdown({
  sessionSlug,
  counts,
}: {
  sessionSlug: string;
  counts: StatusCount[];
}) {
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {counts.map(({ status, count }) => (
        <li key={status}>
          <Link
            href={sessionFilterHref(sessionSlug, {
              kind: null,
              result: status,
            })}
            className="flex h-full min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 hover:border-primary"
          >
            <BillStatusIcon
              status={status}
              className="size-5 shrink-0 text-primary"
            />
            <span className="min-w-0 flex-1 text-ink">
              {BILL_STATUS_LABELS[status]}
            </span>
            <span className="shrink-0 text-ink">
              <span className="text-xl font-bold">{count}</span>
              <span className="text-sm">件</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
