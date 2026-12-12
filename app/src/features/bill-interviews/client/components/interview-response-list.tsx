import { Link } from "@void/react";
import type { Href } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { InterviewResponseListItem } from "../../server/repositories/interview-response-repository.ts";
import {
  INTERVIEW_AI_CHECK_STATUS_LABELS,
  INTERVIEW_AI_FLAG_LABELS,
  INTERVIEW_NO_STANCE_LABEL,
  INTERVIEW_REVIEW_STATUS_LABELS,
  INTERVIEW_STANCE_LABELS,
} from "../../shared/utils/interview-labels.ts";

/** AI の確認の結果（印・まだ・失敗）。 */
export function InterviewAiCheckBadges({
  status,
  flags,
}: {
  status: InterviewResponseListItem["aiCheckStatus"];
  flags: InterviewResponseListItem["aiFlags"];
}) {
  if (status !== "done") {
    return (
      <span className="rounded-md border border-caution-line bg-caution-surface px-2 text-sm text-caution">
        {INTERVIEW_AI_CHECK_STATUS_LABELS[status]}
      </span>
    );
  }
  if (flags.length === 0) {
    return (
      <span className="rounded-md bg-surface-muted px-2 text-sm">
        AI の印なし
      </span>
    );
  }
  return (
    <>
      {flags.map((flag) => (
        <span
          key={flag}
          className="rounded-md border border-danger px-2 text-sm font-bold text-danger"
        >
          {INTERVIEW_AI_FLAG_LABELS[flag]}
        </span>
      ))}
    </>
  );
}

/**
 * 管理画面の、インタビューの回答の一覧。要約の頭だけを出す（全文は1件の画面で読む）。
 * 回答の文は文字のまま出す（HTML として読ませない・リンクにしない）。
 */
export function InterviewResponseList({
  interviewId,
  responses,
  now,
}: {
  interviewId: number;
  responses: InterviewResponseListItem[];
  now: Date;
}) {
  if (responses.length === 0) {
    return <p className="text-ink-muted">この条件の回答はありません。</p>;
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {responses.map((response) => (
        <li key={response.id} className="space-y-1 py-3">
          <p className="flex flex-wrap items-baseline gap-2">
            <Link
              href={
                `/admin/interviews/${interviewId}/responses/${response.id}` as Href
              }
              className="font-bold text-primary underline underline-offset-4"
            >
              回答 #{response.id}
            </Link>
            <span className="text-sm text-ink-muted">
              {formatJapanDateTime(response.submittedAt, now)}・答え
              {response.answerCount}つ・
              {response.stance
                ? INTERVIEW_STANCE_LABELS[response.stance]
                : `立場: ${INTERVIEW_NO_STANCE_LABEL}`}
            </span>
          </p>
          <p className="flex flex-wrap gap-2">
            <span className="rounded-md bg-surface-muted px-2 text-sm font-bold">
              {INTERVIEW_REVIEW_STATUS_LABELS[response.reviewStatus]}
            </span>
            <InterviewAiCheckBadges
              status={response.aiCheckStatus}
              flags={response.aiFlags}
            />
          </p>
          <p className="whitespace-pre-wrap break-words text-sm">
            {response.summaryHead}
            {response.summaryHead.length >= 80 ? "…" : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
