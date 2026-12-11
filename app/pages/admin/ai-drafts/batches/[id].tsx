import { Link } from "@void/react";
import { CircleAlert, OctagonX, RotateCw } from "lucide-react";
import type { RouteUrl } from "void/routes";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { AiDraftBatchStatusBadge } from "#src/features/ai-drafts/client/components/ai-draft-batch-list.tsx";
import type { Props } from "./[id].server.ts";

const COVERAGE_STYLES = {
  found: "border-line-strong text-ink",
  cited_not_found: "border-caution-line text-caution",
  none: "border-line text-ink-muted",
} as const;

export default function AdminAiDraftBatchDetailPage({
  shell,
  sessionName,
  sessionId,
  batch,
  items,
  coverageCounts,
  now,
}: Props) {
  const nowDate = new Date(now);
  const reloadPath = `/admin/ai-drafts/batches/${batch.id}`;
  return (
    <AdminShell
      shell={shell}
      title={`AI の下書きのまとめての作成（${sessionName}）`}
      description={
        <p>
          議案ごとにできた下書きは、候補として残っているだけです。解説の画面で出典と照らし合わせ、確かめてから取り込み、公開してください。「資料に記述なし」の議案は、議案の情報（番号・件名など）だけで書いた短い下書きです。
        </p>
      }
      actions={
        <Link
          href={`/admin/ai-drafts/batch?session=${sessionId}` as RouteUrl}
          className="text-sm text-primary underline underline-offset-4"
        >
          この会期でまとめて作らせる画面へ
        </Link>
      }
    >
      <section aria-labelledby="batch-summary-heading" className="space-y-3">
        <h2 id="batch-summary-heading" className="sr-only">
          まとめての作成の状態
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <AiDraftBatchStatusBadge
            status={batch.status}
            label={batch.statusLabel}
          />
          <span className="text-sm">
            {formatJapanDateTime(batch.startedAt, nowDate)} 開始・
            {batch.actorName}
          </span>
          {batch.stopReasonLabel && (
            <span className="text-sm">（{batch.stopReasonLabel}）</span>
          )}
        </div>
        {batch.stalled && (
          <p className="flex gap-2 text-sm text-caution">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            30分より長く進んでいません。止まっている可能性があります。
          </p>
        )}
        {batch.errorMessage && (
          <p className="text-sm break-all text-danger">
            失敗の理由: {batch.errorMessage}
          </p>
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "対象", value: `${batch.targetCount}件` },
            { label: "できた", value: `${batch.succeededCount}件` },
            {
              label: "失敗／飛ばした",
              value: `${batch.failedCount}件／${batch.skippedCount}件`,
            },
            {
              label: batch.status === "running" ? "残り" : "作らなかった",
              value: `${batch.remainingCount}件`,
            },
            {
              label: "費用（目安）／上限",
              value: `${batch.cost}／${batch.costLimit}`,
            },
            {
              label: "入力／出力トークン",
              value: `${batch.inputTokens}／${batch.outputTokens}`,
            },
            { label: "うちキャッシュ", value: batch.cacheReadTokens },
            { label: "かかった時間", value: batch.duration },
          ].map((item) => (
            <div key={item.label} className="rounded bg-surface-muted p-3">
              <dt className="text-sm text-ink-muted">{item.label}</dt>
              <dd className="font-bold break-all">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-ink-muted">
          モデル {batch.modelId}・資料 {batch.sourceCount}件（
          {batch.sourceTextLength.toLocaleString("ja-JP")}字）:{" "}
          {batch.sources.map((source) => source.title).join("、")}
          。貼った本文は、作り終えたら消します（記録には残しません）。
        </p>
        {batch.status === "running" && (
          <div className="flex flex-wrap gap-2">
            <a href={reloadPath} className={buttonClassName("secondary")}>
              <RotateCw aria-hidden="true" className="size-4" />
              読み込み直す
            </a>
            {batch.stopRequested ? (
              <p className="text-sm">
                {batch.stopRequested.byName}が
                {formatJapanDateTime(batch.stopRequested.at, nowDate)}
                に止めました。いま作っている議案が終わったところで止まります。
              </p>
            ) : (
              <ActionForm
                action="/admin/ai-drafts/batches/[id]?stop"
                params={{ id: String(batch.id) }}
                label="止める"
                confirm={{
                  title: "まとめての作成を止めますか",
                  body: [
                    "いま作っている議案が終わったところで止まり、残りの議案は作りません。",
                    "できた下書きは残ります。残りの議案は、あとでもう一度まとめて作らせるか、1件ずつ作らせてください。",
                  ],
                  confirmLabel: "止める",
                  tone: "danger",
                }}
              >
                <SubmitButton variant="danger">
                  <OctagonX aria-hidden="true" className="size-4" />
                  止める
                </SubmitButton>
              </ActionForm>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="batch-items-heading" className="space-y-3">
        <h2 id="batch-items-heading" className="text-lg font-bold">
          議案ごとの結果
        </h2>
        <p className="text-sm">
          資料に記述あり {coverageCounts.found}件・要確認{" "}
          {coverageCounts.citedNotFound}件・資料に記述なし {coverageCounts.none}
          件。「資料に記述あり」は、下書きの記述の抜き出しが、貼った資料の中に見つかったものです。
        </p>
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="whitespace-nowrap text-sm text-ink-muted">
                  {item.numberLabel}
                </span>
                <Link
                  href={
                    `/admin/bills/${item.billId}/explanations/standard` as RouteUrl
                  }
                  className="font-bold text-primary underline-offset-4 hover:underline"
                >
                  {item.title}
                  <span className="sr-only">（解説の画面へ）</span>
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded border border-line px-2 py-0.5 text-xs">
                  {item.statusLabel}
                </span>
                {item.coverage && item.coverageLabel && (
                  <span
                    className={`rounded border px-2 py-0.5 text-xs ${COVERAGE_STYLES[item.coverage]}`}
                  >
                    {item.coverageLabel}
                  </span>
                )}
                {item.cost && (
                  <span className="text-ink-muted">
                    費用（目安） {item.cost}・{item.duration}
                  </span>
                )}
              </div>
              {item.reason && (
                <p
                  className={`text-sm break-all ${item.status === "failed" ? "text-danger" : "text-ink-muted"}`}
                >
                  {item.status === "failed" ? "失敗の理由" : "理由"}:{" "}
                  {item.reason}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
