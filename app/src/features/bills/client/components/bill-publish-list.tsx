import { Link } from "@void/react";
import { CircleAlert, Send, Star } from "lucide-react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import type { ConfirmOptions } from "#src/features/admin/client/components/confirm-dialog.tsx";
import type { FormObject } from "#src/features/admin/shared/utils/form-entries.ts";
import { BILL_ONLY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import type { BillListItem } from "../../shared/utils/bill-list-items.ts";
import { PublishStatusBadge } from "./publish-status-badge.tsx";

const CHECKLIST = {
  name: CHECKLIST_FIELD,
  legend: "公開の前に確かめる項目（公開するすべての議案について）",
  options: toChecklistOptions(BILL_ONLY_PUBLISH_CHECKLIST),
};

const PUBLISH_NOTES = [
  "公開すると、公開ページに出ます。あとから1件ずつ非公開（下書き）に戻せます。",
  "公開する議案の番号・件名・結果と出典を、県議会のページと照らし合わせてから、下の項目にチェックしてください。チェックは保存しません。",
];

/**
 * まとめて公開する前の確認。議案の基本情報だけを公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・3・5）を出し、すべてにチェックするまで公開できない。
 * 選んでいないときは確認をはさまず、サーバーの「選んでください」を出す。
 */
function publishConfirm(
  data: FormObject,
  selectedSession: { name: string; drafts: number } | null
): ConfirmOptions | null {
  if (data.op === "session_drafts" && selectedSession) {
    return {
      title: `${selectedSession.name}の下書き${selectedSession.drafts}件を公開しますか`,
      body: PUBLISH_NOTES,
      confirmLabel: "全部公開する",
      checklist: CHECKLIST,
    };
  }
  const count = Array.isArray(data.ids) ? data.ids.length : 0;
  if (data.op === "selected" && count > 0) {
    return {
      title: `選んだ${count}件の議案を公開しますか`,
      body: PUBLISH_NOTES,
      confirmLabel: "公開する",
      checklist: CHECKLIST,
    };
  }
  return null;
}

/**
 * 議案の一覧。下書きの議案にはチェックを付け、まとめて公開できる。
 * 会期で絞っているときは、その会期の下書きを全部公開するボタンも出す。
 * どちらも、確認の画面で確かめる項目にチェックしてから公開する。
 */
export function BillPublishList({
  items,
  selectedSession,
}: {
  items: BillListItem[];
  selectedSession: { id: number; name: string; drafts: number } | null;
}) {
  const draftsShown = items.filter((item) => item.publishStatus === "draft");
  return (
    <ActionForm
      action="/admin/bills?publish"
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
          選んだ議案を公開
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
          チェックできるのは下書きの議案です。
        </p>
      </div>
      <FieldError name="ids" />
      <FieldError name={CHECKLIST_FIELD} />
      {items.length === 0 ? (
        <p className="rounded bg-surface-muted p-4">
          条件に合う議案はありません。
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {items.map((item) => {
            const checkboxId = `bill-${item.id}`;
            return (
              <li key={item.id} className="flex items-start gap-3 py-3">
                <div className="flex w-6 shrink-0 justify-center pt-1">
                  {item.publishStatus === "draft" && (
                    <input
                      id={checkboxId}
                      type="checkbox"
                      name="ids[]"
                      value={item.id}
                      aria-label={`${item.number} ${item.title}を選ぶ`}
                      className="size-5"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="whitespace-nowrap text-sm text-ink-muted">
                      {item.number}
                    </span>
                    <Link
                      href={`/admin/bills/${item.id}`}
                      className="font-bold text-primary underline-offset-4 hover:underline"
                    >
                      {item.title}
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <PublishStatusBadge status={item.publishStatus} />
                    {item.featured && (
                      <span className="inline-flex items-center gap-1 rounded border border-primary px-2 py-0.5 text-xs text-primary">
                        <Star aria-hidden="true" className="size-3" />
                        注目
                      </span>
                    )}
                    <span className="rounded border border-line px-2 py-0.5 text-xs">
                      {item.kindLabel}
                    </span>
                    <span className={item.decided ? "" : "text-ink-muted"}>
                      {item.resultLabel}
                    </span>
                    {!selectedSession && (
                      <span className="text-ink-muted">{item.sessionName}</span>
                    )}
                    {item.hasPendingCandidate && (
                      <Link
                        href="/admin/changes"
                        className="inline-flex items-center gap-1 text-caution underline underline-offset-4"
                      >
                        <CircleAlert aria-hidden="true" className="size-4" />
                        変更の候補あり
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ActionForm>
  );
}
