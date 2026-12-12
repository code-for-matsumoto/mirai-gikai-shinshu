import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { INTERVIEW_REPORT_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import { toChecklistOptions } from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import type { InterviewReportPublishStatus } from "../../shared/types/interview-report-values.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(
  INTERVIEW_REPORT_PUBLISH_CHECKLIST
);

export type InterviewReportPublishState = {
  publishStatus: InterviewReportPublishStatus;
  revision: number;
  hasUnpublishedChanges: boolean;
  /** 回答の文を写している疑いのある欄の数（1つでもあれば公開できない）。 */
  copiedFields: number;
  /** 書きかけの版のもとにした回答の数と、公開できる最低の数（足りなければ公開できない）。 */
  responseCount: number;
  minPublishResponses: number;
  /** 議案が公開されているか（されていなければ、公開しても公開ページに出ない）。 */
  billPublished: boolean;
};

/**
 * 公開の前に確かめる項目と、公開（更新）のボタン。すべてにチェックするまで押せない。
 * チェックの状態は保存しない。サーバーでも、すべての項目の印と写しの疑いを確かめる。
 */
function PublishForm({
  interviewId,
  state,
}: {
  interviewId: number;
  state: InterviewReportPublishState;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  const isUpdate = state.publishStatus === "published";
  return (
    <ActionForm
      action="/admin/interviews/[id]/report?publish"
      params={{ id: String(interviewId) }}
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
        idPrefix="interview-report-checklist"
        legend="公開の前に確かめる項目"
        description={`保存したレポートを、材料にした回答（「含める」とした回答）と見比べてチェックします。すべてにチェックすると、${isUpdate ? "更新" : "公開"}できます。チェックは保存しません。`}
        options={CHECKLIST_OPTIONS}
        name="checklist[]"
        checked={checked}
        onChange={setChecked}
      />
      <SubmitButton variant="primary" disabled={!allChecked}>
        <Send aria-hidden="true" className="size-4" />
        {isUpdate
          ? "公開中のレポートを、保存した内容に更新する"
          : "レポートを公開する"}
      </SubmitButton>
    </ActionForm>
  );
}

/** レポートの公開の状態と、公開・更新・非公開の操作。 */
export function InterviewReportPublishPanel({
  interviewId,
  billLabel,
  state,
}: {
  interviewId: number;
  /** 確認の画面に出す、どの議案のレポートか。 */
  billLabel: string;
  state: InterviewReportPublishState;
}) {
  return (
    <div className="space-y-4">
      {!state.billPublished && (
        <p className="text-sm text-caution">
          議案が公開されていません。公開しても、公開ページには出ません。
        </p>
      )}
      {state.responseCount < state.minPublishResponses ? (
        <p className="text-sm font-bold text-caution">
          このレポートは、もとにした回答が{state.responseCount}
          件で、公開できません（{state.minPublishResponses}
          件より少ないレポートは公開しない決まりです。少ないと、1人ずつの声に近くなるため）。「含める」とした回答が
          {state.minPublishResponses}件以上になってから、作り直してください。
        </p>
      ) : state.copiedFields > 0 ? (
        <p className="text-sm font-bold text-caution">
          回答の文を写している疑いのある欄が{state.copiedFields}
          つあります。下の「書く・直す」で言い換えて保存すると、公開できるようになります。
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
            interviewId={interviewId}
            state={state}
          />
        </>
      )}
      {state.publishStatus === "published" && (
        <ActionForm
          action="/admin/interviews/[id]/report?unpublish"
          params={{ id: String(interviewId) }}
          label="非公開"
          confirm={{
            title: "レポートを非公開（下書き）にしますか",
            body: [
              `${billLabel} の AI インタビューのレポートを、公開ページから外します。`,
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
