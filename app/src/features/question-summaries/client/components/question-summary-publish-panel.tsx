import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { QUESTION_SUMMARY_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { toChecklistOptions } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import type { QuestionSummaryPublishStatus } from "../../shared/types/question-summary-values.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(
  QUESTION_SUMMARY_PUBLISH_CHECKLIST
);

export type QuestionSummaryPublishState = {
  publishStatus: QuestionSummaryPublishStatus;
  revision: number;
  hasUnpublishedChanges: boolean;
  /** 項目と会議録の出典がそろっているか（そろわないと公開できない）。 */
  complete: boolean;
};

/**
 * 公開の前に確かめる項目と、公開（更新）のボタン。すべてにチェックするまで押せない。
 * チェックの状態は保存しない。サーバーでも、すべての項目の印が送られたかを確かめる。
 */
function PublishForm({
  summaryId,
  state,
}: {
  summaryId: number;
  state: QuestionSummaryPublishState;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  const isUpdate = state.publishStatus === "published";
  return (
    <ActionForm
      action="/admin/question-summaries/[id]?publish"
      params={{ id: String(summaryId) }}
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
        idPrefix="question-summary-checklist"
        legend="公開の前に確かめる項目"
        description={`保存した要約を、会議録の PDF の該当するページと1項目ずつ見比べてチェックします。すべてにチェックすると、${isUpdate ? "更新" : "公開"}できます。チェックは保存しません。`}
        options={CHECKLIST_OPTIONS}
        name="checklist[]"
        checked={checked}
        onChange={setChecked}
      />
      <SubmitButton variant="primary" disabled={!allChecked}>
        <Send aria-hidden="true" className="size-4" />
        {isUpdate ? "公開中の要約を、保存した内容に更新する" : "要約を公開する"}
      </SubmitButton>
    </ActionForm>
  );
}

/** 要約の公開の状態と、公開・更新・非公開の操作。 */
export function QuestionSummaryPublishPanel({
  summaryId,
  label,
  state,
  noticePublished,
}: {
  summaryId: number;
  /** 確認の画面に出す、どの要約か（「一般質問（見本 太郎）」）。 */
  label: string;
  state: QuestionSummaryPublishState;
  /** いま公開している発言通告に、この発言者がいるか。 */
  noticePublished: boolean;
}) {
  return (
    <div className="space-y-4">
      {!noticePublished && (
        <p className="text-sm text-caution">
          いま公開している発言通告に、この発言者がいません。公開しても、公開ページには出ません。
        </p>
      )}
      {!state.complete ? (
        <p className="text-sm text-ink-muted">
          項目を1つ以上と、会議録の出典（すべての欄）を保存すると、公開の前に確かめる項目を見てから公開できます。
        </p>
      ) : state.publishStatus === "published" &&
        !state.hasUnpublishedChanges ? (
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
            summaryId={summaryId}
            state={state}
          />
        </>
      )}
      {state.publishStatus === "published" && (
        <ActionForm
          action="/admin/question-summaries/[id]?unpublish"
          params={{ id: String(summaryId) }}
          label="非公開"
          confirm={{
            title: "質問の要約を非公開（下書き）にしますか",
            body: [
              `${label}の要約を、公開ページから外します。`,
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
