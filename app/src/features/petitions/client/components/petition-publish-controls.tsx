import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { PETITION_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type { PetitionPublishStatus } from "../../shared/types/petition-values.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(PETITION_PUBLISH_CHECKLIST);

/**
 * 下書きの請願・陳情を公開するフォーム。請願・陳情を公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・3・5・6）の、すべてにチェックするまで押せない。
 * チェックの状態は保存しない。サーバーでも、すべての項目の印が送られたかを確かめる。
 */
function DraftPublishForm({ petitionId }: { petitionId: number }) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  return (
    <ActionForm
      action="/admin/petitions/[id]?publish"
      params={{ id: String(petitionId) }}
      label="公開"
      fields={[CHECKLIST_FIELD]}
      className="w-full space-y-3"
    >
      <ChecklistFieldset
        idPrefix="petition-checklist"
        legend="公開の前に確かめる項目"
        description="受理番号・件名・結果を県議会のページと照らし合わせ、件名に私人の名前が入っていないことを確かめてチェックします。すべてにチェックすると公開できます。チェックは保存しません。"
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

/** 請願・陳情の公開の状態と、切り替えのボタン。非公開にするときは確認をはさむ。 */
export function PetitionPublishControls({
  petitionId,
  petitionLabel,
  status,
}: {
  petitionId: number;
  petitionLabel: string;
  status: PetitionPublishStatus;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded bg-surface-muted p-3">
      <p className="flex items-center gap-2">
        <span className="text-sm">公開の状態:</span>
        <PublishStatusBadge status={status} />
      </p>
      {status === "draft" ? (
        <DraftPublishForm petitionId={petitionId} />
      ) : (
        <ActionForm
          action="/admin/petitions/[id]?unpublish"
          params={{ id: String(petitionId) }}
          label="非公開"
          confirm={{
            title: "この請願・陳情を非公開（下書き）にしますか",
            body: [
              `${petitionLabel}を、公開ページから外します。`,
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
