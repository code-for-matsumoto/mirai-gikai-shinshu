import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { AiDraftPanel } from "#src/features/ai-drafts/client/components/ai-draft-panel.tsx";
import { ExplanationEditForm } from "#src/features/bill-explanations/client/components/explanation-edit-form.tsx";
import { ExplanationPublishPanel } from "#src/features/bill-explanations/client/components/explanation-publish-panel.tsx";
import { ExplanationStatusBadge } from "#src/features/bill-explanations/client/components/explanation-status-badge.tsx";
import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import type { Props } from "./[level].server.ts";

export default function AdminExplanationPage({
  shell,
  level,
  bill,
  session,
  explanation,
  previewPath,
  publicPath,
  ai,
  now,
}: Props) {
  const billLabel = `${bill.numberLabel} ${bill.title}`;
  const levelLabel = EXPLANATION_LEVEL_LABELS[level];
  return (
    <AdminShell
      shell={shell}
      title={`解説「${levelLabel}」: ${billLabel}`}
      description={
        <p>
          {session.name}
          {explanation &&
            `・最終保存 ${formatJapanDateTime(explanation.updatedAt, new Date(now))}`}
        </p>
      }
    >
      <p>
        <Link
          href={`/admin/bills/${bill.id}`}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          議案の画面に戻る
        </Link>
      </p>

      <section
        aria-labelledby="explanation-publish-heading"
        className="space-y-3 rounded bg-surface-muted p-4"
      >
        <h2
          id="explanation-publish-heading"
          className="flex flex-wrap items-center gap-2 text-lg font-bold"
        >
          公開
          <ExplanationStatusBadge status={explanation?.publishStatus ?? null} />
        </h2>
        {bill.publishStatus === "draft" && (
          <p className="text-sm text-caution">
            議案が下書きのため、解説を公開しても、議案を公開するまで公開ページには出ません。
          </p>
        )}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <li>
            {previewPath ? (
              <a
                href={previewPath}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline underline-offset-4"
              >
                プレビューを開く（保存した内容。新しいタブ）
              </a>
            ) : (
              <span>
                プレビューの URL は、
                <Link
                  href={`/admin/bills/${bill.id}#bill-explanations-heading`}
                  className="text-primary underline underline-offset-4"
                >
                  議案の画面
                </Link>
                で作れます。
              </span>
            )}
          </li>
          {publicPath && (
            <li>
              <a
                href={publicPath}
                className="text-primary underline underline-offset-4"
              >
                公開ページを見る
              </a>
            </li>
          )}
        </ul>
        <ExplanationPublishPanel
          billId={bill.id}
          billLabel={billLabel}
          level={level}
          state={
            explanation && {
              publishStatus: explanation.publishStatus,
              revision: explanation.revision,
              hasUnpublishedChanges: explanation.hasUnpublishedChanges,
            }
          }
        />
      </section>

      <section aria-labelledby="explanation-edit-heading" className="space-y-3">
        <h2 id="explanation-edit-heading" className="text-lg font-bold">
          書く・直す
        </h2>
        {explanation && (
          <p className="text-sm text-ink-muted">
            本文の文字数: 約{explanation.bodyLength.toLocaleString("ja-JP")}
            字（記号と空白を除く）
          </p>
        )}
        <ExplanationEditForm
          // 保存し直したら、出典の行を保存した内容から作り直す。
          key={explanation?.revision ?? 0}
          billId={bill.id}
          level={level}
          values={explanation}
          published={explanation?.publishStatus === "published"}
        />
      </section>

      <section aria-labelledby="ai-draft-heading" className="space-y-3">
        <h2 id="ai-draft-heading" className="text-lg font-bold">
          AI の下書き
        </h2>
        <AiDraftPanel
          billId={bill.id}
          billLabel={billLabel}
          level={level}
          levelLabel={levelLabel}
          ai={ai}
          currentRevision={explanation?.revision ?? null}
          reloadPath={`/admin/bills/${bill.id}/explanations/${level}#ai-draft-heading`}
          now={new Date(now)}
        />
      </section>
    </AdminShell>
  );
}
