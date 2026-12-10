import { EyeOff, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { QUESTION_NOTICE_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(QUESTION_NOTICE_PUBLISH_CHECKLIST);

/**
 * 下書きの版を公開する・公開しないのフォーム。公開は、発言通告を公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・5・6）のすべてにチェックし、確認待ちの発言者がいないときだけ押せる。
 * チェックの状態は保存しない。サーバーでも、すべての項目の印と、確認待ちがないことを確かめる。
 */
export function QuestionNoticeDraftForms({
  sessionId,
  snapshotId,
  pendingCount,
}: {
  sessionId: number;
  snapshotId: number;
  pendingCount: number;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  return (
    <div className="space-y-3 rounded bg-surface-muted p-3">
      <ActionForm
        action="/admin/question-notices/[sessionId]?publish"
        params={{ sessionId: String(sessionId) }}
        label="発言通告の公開"
        fields={[CHECKLIST_FIELD]}
        className="space-y-3"
      >
        <input type="hidden" name="snapshotId" value={snapshotId} />
        <ChecklistFieldset
          idPrefix="question-notice-checklist"
          legend="公開の前に確かめる項目"
          description="会期・日・順位・氏名・質問の項目を県議会のページと見比べ、項目に私人の名前が入っていないことを確かめてチェックします。すべてにチェックすると公開できます。チェックは保存しません。"
          options={CHECKLIST_OPTIONS}
          name={`${CHECKLIST_FIELD}[]`}
          checked={checked}
          onChange={setChecked}
        />
        {pendingCount > 0 && (
          <p className="text-sm font-bold text-caution">
            確認待ちの発言者が{pendingCount}
            人います。議員を選ぶか「結びつけない」を選ぶまで、公開できません。
          </p>
        )}
        <SubmitButton
          variant="primary"
          disabled={!allChecked || pendingCount > 0}
        >
          <Send aria-hidden="true" className="size-4" />
          この版を公開する
        </SubmitButton>
      </ActionForm>
      <ActionForm
        action="/admin/question-notices/[sessionId]?discard"
        params={{ sessionId: String(sessionId) }}
        label="発言通告を公開しない"
        confirm={{
          title: "この発言通告の版を「公開しない」にしますか",
          body: [
            "公開ページの発言通告は、いまのまま変わりません。",
            "同じ内容は、次の取り込みから下書きになりません。県議会のページが変われば、新しい下書きができます。",
          ],
          confirmLabel: "公開しない",
          tone: "danger",
        }}
      >
        <input type="hidden" name="snapshotId" value={snapshotId} />
        <SubmitButton variant="danger">
          <EyeOff aria-hidden="true" className="size-4" />
          公開しない
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

/** 公開している版を非公開に戻すフォーム。確認の画面をはさむ。 */
export function QuestionNoticeWithdrawForm({
  sessionId,
  snapshotId,
}: {
  sessionId: number;
  snapshotId: number;
}) {
  return (
    <ActionForm
      action="/admin/question-notices/[sessionId]?unpublish"
      params={{ sessionId: String(sessionId) }}
      label="発言通告の非公開"
      confirm={{
        title: "この会期の発言通告を非公開にしますか",
        body: [
          "会期の発言通告のページと、議員のページの発言通告が、公開ページから外れます。",
          "県議会のページが変わらなくても、次の取り込みで同じ内容の下書きができます。確かめ直してから、もう一度公開できます。",
        ],
        confirmLabel: "非公開にする",
        tone: "danger",
      }}
    >
      <input type="hidden" name="snapshotId" value={snapshotId} />
      <SubmitButton variant="danger">
        <EyeOff aria-hidden="true" className="size-4" />
        非公開に戻す
      </SubmitButton>
    </ActionForm>
  );
}
