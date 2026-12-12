import { Link } from "@void/react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import type { RouteUrl } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { AiDraftRunView } from "../../shared/utils/ai-draft-views.ts";

const STATUS_STYLES: Record<AiDraftRunView["status"], string> = {
  running: "border-primary text-primary",
  succeeded: "border-line-strong text-ink",
  failed: "border-danger text-danger",
};

function StatusIcon({ status }: { status: AiDraftRunView["status"] }) {
  if (status === "running") {
    return <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />;
  }
  if (status === "failed") {
    return <CircleAlert aria-hidden="true" className="size-4" />;
  }
  return <CircleCheck aria-hidden="true" className="size-4" />;
}

export type AiDraftRunListItem = AiDraftRunView & {
  /** すべての実行の一覧で、どの議案（質問の要約）の実行かを出す。 */
  target?: { href: RouteUrl; label: string };
  /** 渡したものの名前（既定は「出典」。インタビューのレポートは「材料の回答」）。 */
  sourceLabel?: string;
};

/** AI の下書きの実行の記録（新しい順）。使った量と、おおよその費用を出す。 */
export function AiDraftRunList({
  runs,
  now,
}: {
  runs: AiDraftRunListItem[];
  now: Date;
}) {
  if (runs.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4 text-sm">
        AI に下書きを作らせた記録はまだありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {runs.map((run) => (
        // 解説の実行と質問の要約の実行は、別の表の id なので重なる。行き先も鍵に入れる。
        <li
          key={`${run.target?.href ?? ""}:${run.id}`}
          className="space-y-1 p-3"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-sm font-bold ${STATUS_STYLES[run.status]}`}
            >
              <StatusIcon status={run.status} />
              {run.statusLabel}
            </span>
            <span className="text-sm">
              {formatJapanDateTime(run.startedAt, now)} 開始・{run.actorName}
            </span>
          </div>
          {run.target && (
            <p className="text-sm">
              <Link
                href={run.target.href}
                className="text-primary underline underline-offset-4"
              >
                {run.target.label}
              </Link>
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-ink-muted">モデル</dt>
              <dd className="break-all">{run.modelId}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">
                {run.sourceLabel ?? "出典"}
              </dt>
              <dd>
                {run.sourceCount}件・
                {run.sourceTextLength.toLocaleString("ja-JP")}字
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">入力／出力トークン</dt>
              <dd>
                {run.inputTokens}／{run.outputTokens}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">うち推論／キャッシュ</dt>
              <dd>
                {run.reasoningTokens}／{run.cacheReadTokens}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">費用（目安）</dt>
              <dd>{run.cost}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">かかった時間</dt>
              <dd>{run.duration}</dd>
            </div>
          </dl>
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
