import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { BILL_ONLY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import type { BillPublishStatus } from "../../shared/types/bill-values.ts";
import { PublishStatusBadge } from "./publish-status-badge.tsx";

const CHECKLIST_OPTIONS = toChecklistOptions(BILL_ONLY_PUBLISH_CHECKLIST);

/**
 * 下書きの議案を公開するフォーム。議案の基本情報だけを公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・3・5）の、すべてにチェックするまで押せない。
 * チェックの状態は保存しない。サーバーでも、すべての項目の印が送られたかを確かめる。
 */
function DraftPublishForm({ billId }: { billId: number }) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  return (
    <ActionForm
      action="/admin/bills/[id]?publish"
      params={{ id: String(billId) }}
      label="公開"
      fields={[CHECKLIST_FIELD]}
      className="w-full space-y-3"
    >
      <ChecklistFieldset
        idPrefix="bill-checklist"
        legend="公開の前に確かめる項目"
        description="下の内容を県議会のページと照らし合わせ、1つずつ確かめてチェックします。すべてにチェックすると公開できます。チェックは保存しません。"
        options={CHECKLIST_OPTIONS}
        name={`${CHECKLIST_FIELD}[]`}
        checked={checked}
        onChange={setChecked}
      />
      <SubmitButton variant="primary" disabled={!allChecked}>
        <Send aria-hidden="true" className="size-4" />
        公開する
      </SubmitButton>
    </ActionForm>
  );
}

/**
 * 議案の公開の状態と、切り替えのボタン。非公開にすると公開ページから外れるので、確認をはさむ。
 */
export function BillPublishControls({
  billId,
  billLabel,
  status,
}: {
  billId: number;
  billLabel: string;
  status: BillPublishStatus;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded bg-surface-muted p-3">
      <p className="flex items-center gap-2">
        <span className="text-sm">公開の状態:</span>
        <PublishStatusBadge status={status} />
      </p>
      {status === "draft" ? (
        <DraftPublishForm billId={billId} />
      ) : (
        <ActionForm
          action="/admin/bills/[id]?unpublish"
          params={{ id: String(billId) }}
          label="非公開"
          confirm={{
            title: "この議案を非公開（下書き）にしますか",
            body: [
              `${billLabel}を、公開ページから外します。`,
              "外したあとも、もう一度公開できます。",
            ],
            confirmLabel: "非公開にする",
            tone: "danger",
          }}
        >
          <SubmitButton variant="danger">
            <EyeOff aria-hidden="true" className="size-4" />
            非公開（下書き）に戻す
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
