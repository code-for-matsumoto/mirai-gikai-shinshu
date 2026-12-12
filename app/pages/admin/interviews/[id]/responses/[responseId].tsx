import { Link } from "@void/react";
import { ArrowLeft, Check, RefreshCw, Trash2, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Href } from "void/routes";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { InterviewAiCheckBadges } from "#src/features/bill-interviews/client/components/interview-response-list.tsx";
import {
  INTERVIEW_NO_STANCE_LABEL,
  INTERVIEW_REVIEW_STATUS_LABELS,
  INTERVIEW_STANCE_LABELS,
} from "#src/features/bill-interviews/shared/utils/interview-labels.ts";
import type { Props } from "./[responseId].server.ts";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
      <dt className="text-sm font-bold text-ink-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

export default function AdminInterviewResponsePage({
  shell,
  interview,
  bill,
  response,
  canRetryAiCheck,
  now,
}: Props) {
  const nowDate = new Date(now);
  const params = {
    id: String(interview.id),
    responseId: String(response.id),
  };
  return (
    <AdminShell
      shell={shell}
      title={`インタビューの回答 #${response.id}`}
      description={
        <p>
          {bill.label}
          のインタビューの回答です。公開しません。読んで、レポートに含めるかを決めます。個人の情報や誹謗中傷が書かれていたら、含めないか、消してください。
        </p>
      }
    >
      <p>
        <Link
          href={`/admin/interviews/${interview.id}#responses` as Href}
          className="inline-flex items-center gap-1 text-sm text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          インタビューの画面に戻る
        </Link>
      </p>

      <dl className="divide-y divide-line border-y border-line">
        <Fact label="受け付けた日時">
          <time dateTime={response.submittedAt}>
            {formatJapanDateTime(response.submittedAt, nowDate)}
          </time>
        </Fact>
        <Fact label="立場">
          {response.stance
            ? INTERVIEW_STANCE_LABELS[response.stance]
            : INTERVIEW_NO_STANCE_LABEL}
        </Fact>
        <Fact label="答えの数">{response.answerCount}</Fact>
        <Fact label="同意した文面">{response.consentVersion} の版</Fact>
        <Fact label="レポート">
          <strong>
            {INTERVIEW_REVIEW_STATUS_LABELS[response.reviewStatus]}
          </strong>
          {response.reviewedAt && (
            <span className="ml-2 text-sm text-ink-muted">
              {formatJapanDateTime(response.reviewedAt, nowDate)}に
              {response.reviewedByName ?? "管理者"}が決めた
            </span>
          )}
        </Fact>
        <Fact label="AI の確認">
          <span className="flex flex-wrap gap-2">
            <InterviewAiCheckBadges
              status={response.aiCheckStatus}
              flags={response.aiFlags}
            />
          </span>
          {response.aiCheckErrorKind && (
            <span className="mt-1 block text-sm text-ink-muted">
              失敗の種類: {response.aiCheckErrorKind}
            </span>
          )}
          <span className="mt-1 block text-sm text-ink-muted">
            AI の印は疑いです。含めるかは、読んで決めてください。
          </span>
        </Fact>
      </dl>

      {canRetryAiCheck && (
        <ActionForm
          action="/admin/interviews/[id]/responses/[responseId]?retryAiCheck"
          params={params}
          label="AI の確認をやり直す"
        >
          <SubmitButton>
            <RefreshCw aria-hidden="true" className="size-4" />
            AI の確認をやり直す
          </SubmitButton>
        </ActionForm>
      )}

      <section aria-labelledby="response-summary-heading" className="space-y-2">
        <h2 id="response-summary-heading" className="text-lg font-bold">
          要約（参加者が確かめて送ったもの）
        </h2>
        {/* 文字のまま出す（HTML として読ませない・リンクにしない）。 */}
        <p className="whitespace-pre-wrap break-words rounded border border-line bg-surface-muted p-4">
          {response.summary}
        </p>
      </section>

      <section
        aria-labelledby="response-transcript-heading"
        className="space-y-2"
      >
        <h2 id="response-transcript-heading" className="text-lg font-bold">
          対話
        </h2>
        <p className="text-sm text-ink-muted">
          送られた文章をそのまま出しています。URL
          らしい文字もリンクにしていません。
        </p>
        <ol className="space-y-3">
          {response.transcript.map((turn, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 対話の並びは変わらない
              key={index}
              className={`rounded border p-3 ${
                turn.role === "interviewer"
                  ? "border-line bg-surface-muted"
                  : "border-line-strong"
              }`}
            >
              <p className="text-xs font-bold text-ink-muted">
                {turn.role === "interviewer" ? "AI の質問" : "参加者の答え"}
              </p>
              <p className="whitespace-pre-wrap break-words">{turn.content}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="response-review-heading" className="space-y-3">
        <h2 id="response-review-heading" className="text-lg font-bold">
          レポートに含めるか
        </h2>
        <p className="text-sm text-ink-muted">
          「含める」とした回答だけが、レポート（#89）の材料になります。あとから変えられます。
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionForm
            action="/admin/interviews/[id]/responses/[responseId]?review"
            params={params}
            label="レポートに含める"
            fields={["decision"]}
          >
            <input type="hidden" name="decision" value="included" />
            <SubmitButton
              variant={
                response.reviewStatus === "included" ? "secondary" : "primary"
              }
            >
              <Check aria-hidden="true" className="size-4" />
              含める
            </SubmitButton>
          </ActionForm>
          <ActionForm
            action="/admin/interviews/[id]/responses/[responseId]?review"
            params={params}
            label="レポートに含めない"
            fields={["decision"]}
          >
            <input type="hidden" name="decision" value="excluded" />
            <SubmitButton>
              <X aria-hidden="true" className="size-4" />
              含めない
            </SubmitButton>
          </ActionForm>
        </div>
      </section>

      <section aria-labelledby="response-delete-heading" className="space-y-3">
        <h2 id="response-delete-heading" className="text-lg font-bold">
          消す
        </h2>
        <ActionForm
          action="/admin/interviews/[id]/responses/[responseId]?delete"
          params={params}
          label="回答を消す"
          confirm={{
            title: `回答 #${response.id} を消しますか`,
            body: [
              "対話と要約を消します。もとに戻せません。",
              "操作の記録には、回答の番号と受け付けた日時だけを残します。",
            ],
            confirmLabel: "消す",
            tone: "danger",
          }}
        >
          <SubmitButton variant="danger">
            <Trash2 aria-hidden="true" className="size-4" />
            この回答を消す
          </SubmitButton>
        </ActionForm>
      </section>
    </AdminShell>
  );
}
