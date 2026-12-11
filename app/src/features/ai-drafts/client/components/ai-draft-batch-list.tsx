import { Link } from "@void/react";
import { CircleAlert, CircleCheck, LoaderCircle, OctagonX } from "lucide-react";
import type { RouteUrl } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { AiDraftBatchView } from "../../shared/utils/ai-draft-batch-views.ts";

const STATUS_STYLES: Record<AiDraftBatchView["status"], string> = {
  running: "border-primary text-primary",
  succeeded: "border-line-strong text-ink",
  failed: "border-danger text-danger",
  stopped: "border-caution-line text-caution",
};

export function AiDraftBatchStatusBadge({
  status,
  label,
}: {
  status: AiDraftBatchView["status"];
  label: string;
}) {
  const icon =
    status === "running" ? (
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
    ) : status === "failed" ? (
      <CircleAlert aria-hidden="true" className="size-4" />
    ) : status === "stopped" ? (
      <OctagonX aria-hidden="true" className="size-4" />
    ) : (
      <CircleCheck aria-hidden="true" className="size-4" />
    );
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm font-bold ${STATUS_STYLES[status]}`}
    >
      {icon}
      {label}
    </span>
  );
}

export type AiDraftBatchListItem = AiDraftBatchView & { sessionName: string };

/** まとめて作らせた記録（新しい順）。件数と費用の目安を出し、結果の画面へつなぐ。 */
export function AiDraftBatchList({
  batches,
  now,
}: {
  batches: AiDraftBatchListItem[];
  now: Date;
}) {
  if (batches.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4 text-sm">
        まとめて作らせた記録はまだありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {batches.map((batch) => (
        <li key={batch.id} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AiDraftBatchStatusBadge
              status={batch.status}
              label={batch.statusLabel}
            />
            <Link
              href={`/admin/ai-drafts/batches/${batch.id}` as RouteUrl}
              className="font-bold text-primary underline underline-offset-4"
            >
              {batch.sessionName}の{batch.targetCount}件
            </Link>
            <span className="text-sm">
              {formatJapanDateTime(batch.startedAt, now)} 開始・
              {batch.actorName}
            </span>
          </div>
          <p className="text-sm">
            できた {batch.succeededCount}件・失敗 {batch.failedCount}
            件・飛ばした {batch.skippedCount}件
            {batch.remainingCount > 0 &&
              `・${batch.status === "running" ? "残り" : "作らなかった"} ${batch.remainingCount}件`}
            ・費用（目安） {batch.cost}
            {batch.stopReasonLabel && `（${batch.stopReasonLabel}）`}
          </p>
          {batch.stalled && (
            <p className="text-sm text-caution">
              30分より長く進んでいません。止まっている可能性があります。
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
