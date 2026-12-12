import { Link } from "@void/react";
import { ArrowLeft, CircleAlert } from "lucide-react";
import type { Href } from "void/routes";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { AiDraftRunList } from "#src/features/ai-drafts/client/components/ai-draft-run-list.tsx";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import { InterviewReportEditForm } from "#src/features/bill-interviews/client/components/interview-report-edit-form.tsx";
import { InterviewReportPublishPanel } from "#src/features/bill-interviews/client/components/interview-report-publish-panel.tsx";
import { InterviewReportStartPanel } from "#src/features/bill-interviews/client/components/interview-report-start-panel.tsx";
import { InterviewReportStats } from "#src/features/bill-interviews/client/components/interview-report-stats.tsx";
import type { Props } from "./report.server.ts";

const linkClass = "text-primary underline underline-offset-4";

export default function AdminInterviewReportPage({
  shell,
  interview,
  bill,
  material,
  ai,
  report,
  now,
}: Props) {
  const nowDate = new Date(now);
  const base = `/admin/interviews/${interview.id}`;
  const warnings = report?.warnings ?? {
    copied: [],
    contacts: [],
    counts: [],
  };
  return (
    <AdminShell
      shell={shell}
      title={`AI インタビューのレポート: ${bill.label}`}
      description={
        <p>
          「含める」とした回答をもとに AI
          が下書きを作り、管理者が回答と見比べて直してから公開します。個々の回答は公開しません。
        </p>
      }
    >
      <p>
        <Link
          href={base as Href}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          AI インタビューの画面に戻る
        </Link>
      </p>

      <section aria-labelledby="report-ai-heading" className="space-y-3">
        <h2 id="report-ai-heading" className="text-lg font-bold">
          AI に作らせる
        </h2>
        <InterviewReportStartPanel
          interviewId={interview.id}
          data={{
            modelId: ai.modelId,
            missing: ai.missing,
            running: ai.running,
            material,
          }}
          hasReport={report !== null}
          reloadPath={`${base}/report#report-ai-heading`}
          now={nowDate}
        />
      </section>

      {report === null ? (
        <p className="rounded bg-surface-muted p-4 text-sm">
          まだレポートはありません。上の「AI
          にレポートを作らせる」で下書きを作ります。
        </p>
      ) : (
        <>
          <section
            aria-labelledby="report-publish-heading"
            className="space-y-3 rounded bg-surface-muted p-4"
          >
            <h2
              id="report-publish-heading"
              className="flex flex-wrap items-center gap-2 text-lg font-bold"
            >
              公開
              <PublishStatusBadge status={report.publishStatus} />
            </h2>
            {report.publishStatus === "published" && bill.published && (
              <p className="text-sm">
                <Link href={bill.reportPath} className={linkClass}>
                  公開ページを見る
                </Link>
                {report.publishedAt &&
                  `（${formatJapanDateTime(report.publishedAt, nowDate)}に公開）`}
              </p>
            )}
            <InterviewReportPublishPanel
              interviewId={interview.id}
              billLabel={bill.label}
              state={{
                publishStatus: report.publishStatus,
                revision: report.revision,
                hasUnpublishedChanges: report.hasUnpublishedChanges,
                copiedFields: warnings.copied.length,
                responseCount: report.stats.responseCount,
                minPublishResponses: material.limits.minPublishResponses,
                billPublished: bill.published,
              }}
            />
          </section>

          <section aria-labelledby="report-stats-heading" className="space-y-3">
            <h2 id="report-stats-heading" className="text-lg font-bold">
              材料にした回答
            </h2>
            <p className="text-sm text-ink-muted">
              {formatJapanDateTime(report.generatedAt, nowDate)} に AI（
              {report.modelId}
              ）が作ったときに材料にした回答の数です。数は AI
              が書いたものではなく、回答の記録から数えました。公開ページにも、この数を出します。
            </p>
            {report.removedMaterial > 0 && (
              <p className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
                <CircleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                材料にした回答のうち{report.removedMaterial}
                件は、そのあと「含めない」に変わったか、消えました。その回答から書いたところがないか確かめ、必要なら作り直してください（数は作ったときのままです）。
              </p>
            )}
            <InterviewReportStats
              responseCount={report.stats.responseCount}
              period={report.period}
              stanceRows={report.stanceRows}
            />
          </section>

          <section aria-labelledby="report-edit-heading" className="space-y-3">
            <h2 id="report-edit-heading" className="text-lg font-bold">
              書く・直す
            </h2>
            <p className="text-sm text-ink-muted">
              最終保存 {formatJapanDateTime(report.updatedAt, nowDate)}（
              {report.editedByName ?? "AI が作った版"}
              ）。保存しても公開ページは変わりません。
            </p>
            {(warnings.copied.length > 0 ||
              warnings.contacts.length > 0 ||
              warnings.counts.length > 0) && (
              <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
                <CircleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                <div className="space-y-1">
                  {warnings.copied.length > 0 && (
                    <p className="font-bold">
                      回答の文を写している疑いのある欄:{" "}
                      {warnings.copied
                        .map(
                          (item) => `${item.label}（${item.longestRun}文字）`
                        )
                        .join("、")}
                      。言い換えて保存するまで、公開できません。
                    </p>
                  )}
                  {warnings.contacts.length > 0 && (
                    <p>
                      URL・メールアドレス・電話番号らしい文字のある欄:{" "}
                      {warnings.contacts.join("、")}
                      。だれかが分かる情報でないか確かめてください。
                    </p>
                  )}
                  {warnings.counts.length > 0 && (
                    <p>
                      件数・人数らしい文字のある欄: {warnings.counts.join("、")}
                      。件数は回答の記録から数えて別に出すので、食い違っていないか確かめ、なるべく「多くの回答」などの言い方にしてください。
                    </p>
                  )}
                </div>
              </div>
            )}
            <InterviewReportEditForm
              // 保存し直したら、欄を保存した内容から作り直す。
              key={report.revision}
              interviewId={interview.id}
              revision={report.revision}
              content={report.content}
              warnings={warnings}
            />
          </section>
        </>
      )}

      <section aria-labelledby="report-runs-heading" className="space-y-3">
        <h2 id="report-runs-heading" className="text-lg font-bold">
          このインタビューで AI に作らせた記録
        </h2>
        <AiDraftRunList runs={ai.runs} now={nowDate} />
      </section>
    </AdminShell>
  );
}
