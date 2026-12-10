import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { PUBLISH_CHECKLIST } from "../../shared/data/publish-checklist.ts";
import type { ExplanationLevel } from "../../shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "../../shared/utils/explanation-labels.ts";
import { toChecklistOptions } from "../../shared/utils/publish-checklist-field.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(PUBLISH_CHECKLIST);

export type ExplanationPublishState = {
  publishStatus: "draft" | "published";
  revision: number;
  hasUnpublishedChanges: boolean;
};

/**
 * 公開の前に確かめる項目と、公開（更新）のボタン。
 * すべてにチェックするまで、ボタンを押せない。チェックの状態は保存しない（B1）。
 * サーバーでも、すべての項目の印が送られてきたかを確かめる。
 */
function PublishForm({
  billId,
  level,
  state,
}: {
  billId: number;
  level: ExplanationLevel;
  state: ExplanationPublishState;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  const isUpdate = state.publishStatus === "published";
  return (
    <ActionForm
      action="/admin/bills/[id]/explanations/[level]?publish"
      params={{ id: String(billId), level }}
      label={isUpdate ? "更新" : "公開"}
      fields={["checklist", "checkedRevision"]}
      className="space-y-3"
    >
      <input
        type="hidden"
        name="checkedRevision"
        value={String(state.revision)}
      />
      <ChecklistFieldset
        idPrefix={`checklist-${level}`}
        legend="公開の前に確かめる項目"
        description={`保存した内容をプレビューで開き、1つずつ確かめてチェックします。すべてにチェックすると、${isUpdate ? "更新" : "公開"}できます。チェックは保存しません。`}
        options={CHECKLIST_OPTIONS}
        name="checklist[]"
        checked={checked}
        onChange={setChecked}
      />
      <SubmitButton variant="primary" disabled={!allChecked}>
        <Send aria-hidden="true" className="size-4" />
        {isUpdate
          ? `公開中の「${EXPLANATION_LEVEL_LABELS[level]}」を、保存した内容に更新する`
          : `「${EXPLANATION_LEVEL_LABELS[level]}」を公開する`}
      </SubmitButton>
    </ActionForm>
  );
}

/** 解説の公開の状態と、公開・更新・非公開の操作。 */
export function ExplanationPublishPanel({
  billId,
  billLabel,
  level,
  state,
}: {
  billId: number;
  billLabel: string;
  level: ExplanationLevel;
  state: ExplanationPublishState | null;
}) {
  if (!state) {
    return (
      <p className="text-sm text-ink-muted">
        まだ保存していません。下の欄に書いて保存すると、プレビューで確かめてから公開できます。
      </p>
    );
  }
  const levelLabel = EXPLANATION_LEVEL_LABELS[level];
  return (
    <div className="space-y-4">
      {state.publishStatus === "published" && !state.hasUnpublishedChanges ? (
        <p className="text-sm">
          公開しているものと、保存した内容は同じです。直して保存すると、ここから更新できます。
        </p>
      ) : (
        <>
          {state.hasUnpublishedChanges && (
            <p className="text-sm font-bold text-caution">
              公開していない直しがあります。公開ページには、まだ前の内容が出ています。
            </p>
          )}
          {/* 版が変わったら、チェックを外した状態から始める。 */}
          <PublishForm
            key={state.revision}
            billId={billId}
            level={level}
            state={state}
          />
        </>
      )}
      {state.publishStatus === "published" && (
        <ActionForm
          action="/admin/bills/[id]/explanations/[level]?unpublish"
          params={{ id: String(billId), level }}
          label="非公開"
          confirm={{
            title: `「${levelLabel}」の解説を非公開（下書き）にしますか`,
            body: [
              `${billLabel}の「${levelLabel}」の解説を、公開ページから外します。`,
              "書いた内容は残り、もう一度公開できます（公開の前に確かめる項目を、もう一度見ます）。",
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
