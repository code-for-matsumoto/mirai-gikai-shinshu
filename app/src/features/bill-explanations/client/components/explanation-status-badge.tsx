import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type { ExplanationPublishStatus } from "../../shared/types/bill-explanation-values.ts";

/** 解説の公開の状態の印。まだ書いていなければ「未作成」。 */
export function ExplanationStatusBadge({
  status,
}: {
  status: ExplanationPublishStatus | null;
}) {
  if (status === null) {
    return (
      <span className="inline-block shrink-0 rounded border border-dashed border-line-strong px-2 py-0.5 text-xs text-ink-muted">
        未作成
      </span>
    );
  }
  return <PublishStatusBadge status={status} />;
}
