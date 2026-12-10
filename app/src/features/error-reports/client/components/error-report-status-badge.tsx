import type { ErrorReportStatus } from "../../shared/types/error-report-values.ts";
import { ERROR_REPORT_STATUS_LABELS } from "../../shared/utils/error-report-labels.ts";

/** 対応の状態の印。未対応は目立たせる。 */
export function ErrorReportStatusBadge({
  status,
}: {
  status: ErrorReportStatus;
}) {
  return (
    <span
      className={
        status === "open"
          ? "rounded border border-danger px-2 text-sm font-bold text-danger"
          : "rounded border border-line-strong px-2 text-sm text-ink-muted"
      }
    >
      {ERROR_REPORT_STATUS_LABELS[status]}
    </span>
  );
}
