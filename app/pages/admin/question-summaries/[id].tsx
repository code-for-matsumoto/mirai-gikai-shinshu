import { Link } from "@void/react";
import { ArrowLeft } from "lucide-react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import { QuestionSummaryAiPanel } from "#src/features/question-summaries/client/components/question-summary-ai-panel.tsx";
import { QuestionSummaryEditForm } from "#src/features/question-summaries/client/components/question-summary-edit-form.tsx";
import { QuestionSummaryPublishPanel } from "#src/features/question-summaries/client/components/question-summary-publish-panel.tsx";
import type { Props } from "./[id].server.ts";

export default function AdminQuestionSummaryPage({
  shell,
  summary,
  session,
  notice,
  publicPath,
  ai,
  now,
}: Props) {
  const label = `${summary.kindLabel}（${summary.speakerName}）`;
  const nowDate = new Date(now);
  return (
    <AdminShell
      shell={shell}
      title={`質問の要約: ${label}`}
      description={
        <p>
          {session.name}
          {notice &&
            `・${formatJapaneseDate(notice.speakingOn)}（${notice.speakingOrder}番目）`}
          {notice?.factionLabel && `・${notice.factionLabel}`}
          ・最終保存 {formatJapanDateTime(summary.updatedAt, nowDate)}
        </p>
      }
    >
      <p>
        <Link
          href={`/admin/question-notices/${session.id}#question-summaries-heading`}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          会期の発言通告の画面に戻る
        </Link>
      </p>

      <section
        aria-labelledby="summary-notice-heading"
        className="space-y-2 rounded border border-line p-4"
      >
        <h2 id="summary-notice-heading" className="text-lg font-bold">
          発言通告の項目
        </h2>
        {notice ? (
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {notice.topics.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-caution">
            いま公開している発言通告に、この発言者がいません（通告が直されたか、非公開に戻されました）。
          </p>
        )}
      </section>

      <section
        aria-labelledby="summary-publish-heading"
        className="space-y-3 rounded bg-surface-muted p-4"
      >
        <h2
          id="summary-publish-heading"
          className="flex flex-wrap items-center gap-2 text-lg font-bold"
        >
          公開
          <PublishStatusBadge status={summary.publishStatus} />
        </h2>
        {publicPath && summary.publishStatus === "published" && (
          <p className="text-sm">
            <a
              href={publicPath}
              className="text-primary underline underline-offset-4"
            >
              公開ページを見る
            </a>
          </p>
        )}
        <QuestionSummaryPublishPanel
          summaryId={summary.id}
          label={label}
          noticePublished={notice !== null}
          state={{
            publishStatus: summary.publishStatus,
            revision: summary.revision,
            hasUnpublishedChanges: summary.hasUnpublishedChanges,
            complete: summary.items.length > 0 && summary.source !== null,
          }}
        />
      </section>

      <section aria-labelledby="summary-edit-heading" className="space-y-3">
        <h2 id="summary-edit-heading" className="text-lg font-bold">
          書く・直す
        </h2>
        <QuestionSummaryEditForm
          // 保存し直したら、項目の行を保存した内容から作り直す。
          key={summary.revision}
          summaryId={summary.id}
          values={{
            items: summary.items,
            source: summary.source,
            origin: summary.origin,
          }}
          topicOptions={notice?.topics ?? []}
          published={summary.publishStatus === "published"}
        />
      </section>

      <section aria-labelledby="summary-ai-heading" className="space-y-3">
        <h2 id="summary-ai-heading" className="text-lg font-bold">
          AI の下書き
        </h2>
        <QuestionSummaryAiPanel
          summaryId={summary.id}
          ai={ai}
          source={summary.source}
          canStart={notice !== null}
          currentRevision={summary.revision}
          reloadPath={`/admin/question-summaries/${summary.id}#summary-ai-heading`}
          now={nowDate}
        />
      </section>
    </AdminShell>
  );
}
