import type { BillPublishStatus } from "../../shared/types/bill-values.ts";
import { BILL_PUBLISH_STATUS_LABELS } from "../../shared/utils/bill-labels.ts";

/** 公開の状態の印。公開は藍で塗り、下書きは枠だけにする。 */
export function PublishStatusBadge({ status }: { status: BillPublishStatus }) {
  return (
    <span
      className={
        status === "published"
          ? "inline-block shrink-0 rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-ink"
          : "inline-block shrink-0 rounded border border-line-strong px-2 py-0.5 text-xs text-ink-muted"
      }
    >
      {BILL_PUBLISH_STATUS_LABELS[status]}
    </span>
  );
}
