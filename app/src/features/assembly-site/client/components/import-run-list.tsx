import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { ImportRunView } from "../../shared/utils/import-views.ts";

const STATUS_STYLES: Record<ImportRunView["status"], string> = {
  running: "border-primary text-primary",
  succeeded: "border-line-strong text-ink",
  failed: "border-danger text-danger",
};

const STALLED_STYLE = "border-caution-line bg-caution-surface text-caution";

function StatusIcon({ run }: { run: ImportRunView }) {
  const { status } = run;
  if (run.stalled) {
    return <TriangleAlert aria-hidden="true" className="size-4" />;
  }
  if (status === "running") {
    return <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />;
  }
  if (status === "failed") {
    return <CircleAlert aria-hidden="true" className="size-4" />;
  }
  return <CircleCheck aria-hidden="true" className="size-4" />;
}

/** 取り込みの実行の記録（新しい順）。 */
export function ImportRunList({
  runs,
  now,
}: {
  runs: ImportRunView[];
  now: Date;
}) {
  if (runs.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4">
        取り込みの実行の記録はまだありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {runs.map((run) => (
        <li key={run.id} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm font-bold ${run.stalled ? STALLED_STYLE : STATUS_STYLES[run.status]}`}
            >
              <StatusIcon run={run} />
              {run.statusLabel}
            </span>
            <span className="text-sm">
              {formatJapanDateTime(run.startedAt, now)} 開始
              {run.finishedAt &&
                `・${formatJapanDateTime(run.finishedAt, now)} 終了`}
            </span>
            <span className="text-sm text-ink-muted">{run.triggerLabel}</span>
          </div>
          <p className="text-sm">読んだもの: {run.termsText}</p>
          {run.stalled && (
            <p className="text-sm text-caution">
              始まってから30分より長くたっても、終わっていません。Workflow
              が再試行で待っているか、止まっています。次の取り込みは起動できます。数時間たっても変わらないときは、開発の担当に知らせてください。
            </p>
          )}
          {run.resultText && (
            <p className="text-sm text-ink-muted">{run.resultText}</p>
          )}
          {run.errorMessage && (
            <p className="text-sm break-all text-danger">
              失敗の理由: {run.errorMessage}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
