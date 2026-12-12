import { Link } from "@void/react";
import {
  ArrowLeft,
  CircleAlert,
  DoorClosed,
  DoorOpen,
  FileText,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Href } from "void/routes";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { InterviewResponseList } from "#src/features/bill-interviews/client/components/interview-response-list.tsx";
import { InterviewSettingsForm } from "#src/features/bill-interviews/client/components/interview-settings-form.tsx";
import {
  INTERVIEW_REVIEW_STATUS_LABELS,
  INTERVIEW_STATUS_LABELS,
} from "#src/features/bill-interviews/shared/utils/interview-labels.ts";
import type { Props } from "./[id].server.ts";

const linkClass = "text-primary underline underline-offset-4";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

const REVIEW_TABS = [
  { value: "pending", label: INTERVIEW_REVIEW_STATUS_LABELS.pending },
  { value: "included", label: INTERVIEW_REVIEW_STATUS_LABELS.included },
  { value: "excluded", label: INTERVIEW_REVIEW_STATUS_LABELS.excluded },
  { value: "all", label: "すべて" },
] as const;

export default function AdminInterviewPage({
  shell,
  interview,
  bill,
  openBlockers,
  missing,
  review,
  counts,
  responses,
  total,
  page,
  pages,
  now,
}: Props) {
  const nowDate = new Date(now);
  const base = `/admin/interviews/${interview.id}`;
  const listHref = (next: { review: string; page?: number }) =>
    `${base}?review=${next.review}${next.page && next.page > 1 ? `&page=${next.page}` : ""}#responses` as Href;
  const isOpen = interview.status === "open";
  const publicReady = bill.published && bill.hasPublishedExplanation;
  return (
    <AdminShell
      shell={shell}
      title={`AI インタビュー: ${bill.label}`}
      description={
        <p>
          聞きたいことと質問の柱を書いて保存し、開きます。開くと、議案のページに入口が出ます。回答は公開しません。1件ずつ読んで、レポートに含めるかを決めます。
        </p>
      }
    >
      <p>
        <Link
          href="/admin/interviews"
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          AI インタビューの一覧に戻る
        </Link>
      </p>

      <dl className="divide-y divide-line border-y border-line">
        <Fact label="状態">
          <strong>{INTERVIEW_STATUS_LABELS[interview.status]}</strong>
          {isOpen && interview.openedAt && (
            <span className="ml-2 text-sm text-ink-muted">
              {formatJapanDateTime(interview.openedAt, nowDate)}に開いた
            </span>
          )}
          {!isOpen && interview.closedAt && (
            <span className="ml-2 text-sm text-ink-muted">
              {formatJapanDateTime(interview.closedAt, nowDate)}に閉じた
            </span>
          )}
        </Fact>
        <Fact label="議案">
          <Link href={`/admin/bills/${bill.id}` as Href} className={linkClass}>
            {bill.sessionName} {bill.label}
          </Link>
          {!publicReady && (
            <span className="ml-2 text-sm text-caution">
              （議案か解説が公開されていません）
            </span>
          )}
        </Fact>
        <Fact label="インタビューのページ">
          {publicReady ? (
            <Link
              href={bill.interviewPath}
              className={`${linkClass} break-all`}
            >
              {bill.interviewPath}
            </Link>
          ) : (
            <span className="text-ink-muted">公開ページにはありません</span>
          )}
        </Fact>
        {interview.updatedAt && (
          <Fact label="最後の変更">
            {formatJapanDateTime(interview.updatedAt, nowDate)}（
            {interview.updatedByName ?? "管理者"}）
          </Fact>
        )}
      </dl>

      {missing.length > 0 && (
        <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p>
            AI を呼ぶための設定がされていません（足りない設定:{" "}
            {missing.join("、")}
            ）。開いても、インタビューの画面で質問を作れません。
          </p>
        </div>
      )}

      <section aria-labelledby="interview-status-heading" className="space-y-3">
        <h2 id="interview-status-heading" className="text-lg font-bold">
          開く・閉じる
        </h2>
        {isOpen ? (
          <ActionForm
            action="/admin/interviews/[id]?close"
            params={{ id: String(interview.id) }}
            label="閉じる"
            confirm={{
              title: "このインタビューを閉じますか",
              body: [
                "議案のページの入口が消え、新しい回答を受け付けなくなります（キャッシュが消えるまで数分かかることがあります）。答えている途中の人は、送れなくなります。",
                "受け付けた回答は残ります。あとで開き直せます。",
              ],
              confirmLabel: "閉じる",
              tone: "danger",
            }}
          >
            <SubmitButton>
              <DoorClosed aria-hidden="true" className="size-4" />
              閉じる
            </SubmitButton>
          </ActionForm>
        ) : openBlockers.length > 0 || !publicReady ? (
          <div className="space-y-1 text-sm">
            <p>まだ開けません。</p>
            <ul className="list-disc pl-5">
              {openBlockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
              {!publicReady && (
                <li>
                  議案と、その解説（ふつうか、くわしく）を公開してください
                </li>
              )}
            </ul>
          </div>
        ) : (
          <ActionForm
            action="/admin/interviews/[id]?open"
            params={{ id: String(interview.id) }}
            label="開く"
            confirm={{
              title: "このインタビューを開きますか",
              body: [
                "議案のページに入口が出て、だれでも答えられるようになります。",
                "保存してある「聞きたいこと」はインタビューのページにも出ます。質問の柱に、賛否をたずねるものや、答えを誘導するものがないか、確かめてから開いてください。",
              ],
              confirmLabel: "開く",
            }}
          >
            <SubmitButton variant="primary">
              <DoorOpen aria-hidden="true" className="size-4" />
              開く
            </SubmitButton>
          </ActionForm>
        )}
      </section>

      <section
        aria-labelledby="interview-settings-heading"
        className="space-y-3"
      >
        <h2 id="interview-settings-heading" className="text-lg font-bold">
          聞きたいことと質問の柱
        </h2>
        <InterviewSettingsForm
          interviewId={interview.id}
          goal={interview.goal}
          pillars={interview.pillars}
          aiAvailable={missing.length === 0}
          open={isOpen}
        />
      </section>

      <section aria-labelledby="interview-report-heading" className="space-y-2">
        <h2 id="interview-report-heading" className="text-lg font-bold">
          レポート
        </h2>
        <p className="text-sm">
          「含める」とした回答（いま{counts.included}件）をもとに、AI
          にレポートの下書きを作らせ、直して公開します。
        </p>
        <p>
          <Link
            href={`${base}/report` as Href}
            className={buttonClassName("secondary")}
          >
            <FileText aria-hidden="true" className="size-4" />
            レポートの画面を開く
          </Link>
        </p>
      </section>

      <section aria-labelledby="responses" className="space-y-3">
        <h2 id="responses" className="text-lg font-bold">
          回答
        </h2>
        <p className="text-sm text-ink-muted">
          確認待ち {counts.pending}件・含める {counts.included}件・含めない{" "}
          {counts.excluded}
          件。レポートの材料になるのは「含める」とした回答だけです。
        </p>
        <nav aria-label="回答の絞り込み" className="flex flex-wrap gap-2">
          {REVIEW_TABS.map((tab) => (
            <Link
              key={tab.value}
              href={listHref({ review: tab.value })}
              aria-current={review === tab.value ? "page" : undefined}
              className={`${buttonClassName("secondary")} aria-[current=page]:font-bold aria-[current=page]:bg-surface-muted`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-ink-muted">
          {total}件（{page} / {pages}ページ）
        </p>
        <InterviewResponseList
          interviewId={interview.id}
          responses={responses}
          now={nowDate}
        />
        {pages > 1 && (
          <nav aria-label="ページ" className="flex flex-wrap gap-2">
            {page > 1 && (
              <Link
                href={listHref({ review, page: page - 1 })}
                className={buttonClassName()}
              >
                新しい回答へ
              </Link>
            )}
            {page < pages && (
              <Link
                href={listHref({ review, page: page + 1 })}
                className={buttonClassName()}
              >
                古い回答へ
              </Link>
            )}
          </nav>
        )}
      </section>
    </AdminShell>
  );
}
