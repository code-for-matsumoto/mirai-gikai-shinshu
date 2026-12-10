import { Link } from "@void/react";
import { FilePenLine } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { QUESTION_KIND_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";
import type { QuestionSummaryPublishStatus } from "../../shared/types/question-summary-values.ts";

export type SessionSummarySpeaker = {
  kind: QuestionKind;
  speakerKey: string;
  speakerName: string;
  speakingOn: string;
  speakingOrder: number;
  summary: {
    id: number;
    publishStatus: QuestionSummaryPublishStatus;
    itemCount: number;
  } | null;
};

export type SessionSummaryOrphan = {
  id: number;
  kind: QuestionKind;
  speakerName: string;
  publishStatus: QuestionSummaryPublishStatus;
};

/**
 * 会期の発言通告の画面の「質問の要約」。いま公開している通告の発言者ごとに、要約の状態と、
 * 要約の画面へのリンク（まだなければ、要約を作り始めるボタン）を出す。
 */
export function SessionSummaryList({
  sessionId,
  speakers,
  orphans,
}: {
  sessionId: number;
  speakers: SessionSummarySpeaker[];
  orphans: SessionSummaryOrphan[];
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm">
        会議録が県議会のページに載ったら（閉会からおよそ1〜2か月後）、発言者ごとに、質問と答えの要約を書きます。会議録の本文を貼って
        AI
        に下書きを作らせることもできます。要約は、公開の前に確かめる項目を見てから、1人ずつ公開します。
      </p>
      {speakers.length === 0 ? (
        <p className="rounded bg-surface-muted p-4 text-sm">
          この会期の発言通告を公開すると、発言者ごとに要約を書けます。
        </p>
      ) : (
        <ul className="divide-y divide-line rounded border border-line">
          {speakers.map((speaker) => (
            <li
              key={`${speaker.kind}:${speaker.speakerKey}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm"
            >
              <span className="min-w-0 flex-1">
                <span className="font-bold">{speaker.speakerName}</span>
                <span className="ml-2 text-ink-muted">
                  {QUESTION_KIND_LABELS[speaker.kind]}・
                  {formatJapaneseDate(speaker.speakingOn)}（
                  {speaker.speakingOrder}番目）
                </span>
              </span>
              {speaker.summary ? (
                <>
                  <PublishStatusBadge status={speaker.summary.publishStatus} />
                  <span className="text-ink-muted">
                    {speaker.summary.itemCount}項目
                  </span>
                  <Link
                    href={`/admin/question-summaries/${speaker.summary.id}`}
                    className="text-primary underline underline-offset-4"
                  >
                    要約を開く
                    <span className="sr-only">（{speaker.speakerName}）</span>
                  </Link>
                </>
              ) : (
                <ActionForm
                  action="/admin/question-notices/[sessionId]?openSummary"
                  params={{ sessionId: String(sessionId) }}
                  label={`${speaker.speakerName}の要約`}
                >
                  <input type="hidden" name="kind" value={speaker.kind} />
                  <input
                    type="hidden"
                    name="speakerKey"
                    value={speaker.speakerKey}
                  />
                  <SubmitButton variant="secondary">
                    <FilePenLine aria-hidden="true" className="size-4" />
                    要約を書く
                    <span className="sr-only">（{speaker.speakerName}）</span>
                  </SubmitButton>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {orphans.length > 0 && (
        <div className="space-y-2 text-sm">
          <p>
            いま公開している発言通告にいない発言者の要約（公開ページには出ません）:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {orphans.map((orphan) => (
              <li key={orphan.id}>
                <Link
                  href={`/admin/question-summaries/${orphan.id}`}
                  className="text-primary underline underline-offset-4"
                >
                  {QUESTION_KIND_LABELS[orphan.kind]}（{orphan.speakerName}）
                </Link>
                {orphan.publishStatus === "published" && "・公開中"}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
