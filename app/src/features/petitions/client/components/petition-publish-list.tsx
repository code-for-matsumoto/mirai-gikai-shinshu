import { Link } from "@void/react";
import { CircleAlert, PencilLine, Send } from "lucide-react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import type { ConfirmOptions } from "#src/features/admin/client/components/confirm-dialog.tsx";
import type { FormObject } from "#src/features/admin/shared/utils/form-entries.ts";
import { PETITION_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type {
  PetitionPublishStatus,
  PetitionResult,
} from "../../shared/types/petition-values.ts";
import {
  PETITION_PENDING_LABEL,
  PETITION_RESULT_LABELS,
} from "../../shared/utils/petition-labels.ts";

export type PetitionAdminListItem = {
  id: number;
  numberLabel: string;
  title: string;
  titleSetManually: boolean;
  result: PetitionResult | null;
  publishStatus: PetitionPublishStatus;
  sessionName: string;
  hasPendingCandidate: boolean;
};

const CHECKLIST = {
  name: CHECKLIST_FIELD,
  legend: "公開の前に確かめる項目（公開するすべての請願・陳情について）",
  options: toChecklistOptions(PETITION_PUBLISH_CHECKLIST),
};

const PUBLISH_NOTES = [
  "公開すると、公開ページに出ます。あとから1件ずつ非公開（下書き）に戻せます。",
  "受理番号・件名・結果と出典を県議会のページと照らし合わせ、件名に私人の名前が入っていないことを確かめてから、下の項目にチェックしてください。チェックは保存しません。",
];

/**
 * まとめて公開する前の確認。請願・陳情を公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・3・5・6）を出し、すべてにチェックするまで公開できない。
 * 選んでいないときは確認をはさまず、サーバーの「選んでください」を出す。
 */
function publishConfirm(
  data: FormObject,
  selectedSession: { name: string; drafts: number } | null
): ConfirmOptions | null {
  if (data.op === "session_drafts" && selectedSession) {
    return {
      title: `${selectedSession.name}の下書きの請願・陳情${selectedSession.drafts}件を公開しますか`,
      body: PUBLISH_NOTES,
      confirmLabel: "全部公開する",
      checklist: CHECKLIST,
    };
  }
  const count = Array.isArray(data.ids) ? data.ids.length : 0;
  if (data.op === "selected" && count > 0) {
    return {
      title: `選んだ${count}件の請願・陳情を公開しますか`,
      body: PUBLISH_NOTES,
      confirmLabel: "公開する",
      checklist: CHECKLIST,
    };
  }
  return null;
}

/**
 * 管理画面の請願・陳情の一覧。下書きにはチェックを付け、まとめて公開できる。
 * 会期で絞っているときは、その会期の下書きを全部公開するボタンも出す。
 */
export function PetitionPublishList({
  items,
  selectedSession,
}: {
  items: PetitionAdminListItem[];
  selectedSession: { id: number; name: string; drafts: number } | null;
}) {
  const draftsShown = items.filter((item) => item.publishStatus === "draft");
  return (
    <ActionForm
      action="/admin/petitions?publish"
      label="まとめて公開"
      fields={["ids", "op", "sessionId", CHECKLIST_FIELD]}
      resetOnSuccess
      confirm={(data) => publishConfirm(data, selectedSession)}
      className="space-y-3"
    >
      <input type="hidden" name="sessionId" value={selectedSession?.id ?? ""} />
      <div className="flex flex-wrap items-center gap-2 rounded bg-surface-muted p-3">
        <SubmitButton variant="primary" name="op" value="selected">
          <Send aria-hidden="true" className="size-4" />
          選んだものを公開
        </SubmitButton>
        {selectedSession && selectedSession.drafts > 0 && (
          <SubmitButton name="op" value="session_drafts">
            この会期の下書きを全部公開（{selectedSession.drafts}件）
          </SubmitButton>
        )}
        {!selectedSession && (
          <p className="text-sm text-ink-muted">
            会期で絞ると、その会期の下書きをまとめて公開できます。
          </p>
        )}
        <p className="w-full text-sm text-ink-muted">
          表示中 {items.length}件（うち下書き {draftsShown.length}件）。
          チェックできるのは下書きです。
        </p>
      </div>
      <FieldError name="ids" />
      <FieldError name={CHECKLIST_FIELD} />
      {items.length === 0 ? (
        <p className="rounded bg-surface-muted p-4">
          条件に合う請願・陳情はありません。
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-3">
              <div className="flex w-6 shrink-0 justify-center pt-1">
                {item.publishStatus === "draft" && (
                  <input
                    id={`petition-${item.id}`}
                    type="checkbox"
                    name="ids[]"
                    value={item.id}
                    aria-label={`${item.numberLabel} ${item.title}を選ぶ`}
                    className="size-5"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="whitespace-nowrap text-sm text-ink-muted">
                    {item.numberLabel}
                  </span>
                  <Link
                    href={`/admin/petitions/${item.id}`}
                    className="font-bold text-primary underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <PublishStatusBadge status={item.publishStatus} />
                  <span className={item.result ? "" : "text-ink-muted"}>
                    {item.result
                      ? PETITION_RESULT_LABELS[item.result]
                      : PETITION_PENDING_LABEL}
                  </span>
                  {!selectedSession && (
                    <span className="text-ink-muted">{item.sessionName}</span>
                  )}
                  {item.titleSetManually && (
                    <span className="inline-flex items-center gap-1 text-ink-muted">
                      <PencilLine aria-hidden="true" className="size-4" />
                      件名を手で直した
                    </span>
                  )}
                  {item.hasPendingCandidate && (
                    <a
                      href="#petition-candidates"
                      className="inline-flex items-center gap-1 text-caution underline underline-offset-4"
                    >
                      <CircleAlert aria-hidden="true" className="size-4" />
                      変更の候補あり
                    </a>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ActionForm>
  );
}
