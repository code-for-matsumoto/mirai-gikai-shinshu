import { CircleAlert, EyeOff, Plus, Send } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { BUDGET_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type { BudgetPublishStatus } from "../../shared/types/budget-values.ts";

const CHECKLIST_OPTIONS = toChecklistOptions(BUDGET_PUBLISH_CHECKLIST);

/** 年度を足すフォーム（下書きを作る）。 */
export function BudgetCreateForm({
  nextFiscalYear,
}: {
  nextFiscalYear: number;
}) {
  return (
    <ActionForm
      action="/admin/budgets?create"
      label="当初予算の追加"
      fields={["fiscalYear"]}
      className="space-y-3"
    >
      <TextField
        id="budget-new-fiscal-year"
        name="fiscalYear"
        label="年度（西暦）"
        defaultValue={nextFiscalYear}
        inputMode="numeric"
        required
        hint="例: 2026（令和8年度）。公開ページの URL（/budgets/2026）になります。"
      />
      <SubmitButton variant="primary">
        <Plus aria-hidden="true" className="size-4" />
        下書きを作る
      </SubmitButton>
    </ActionForm>
  );
}

/**
 * 下書きの予算を公開するフォーム。当初予算を公開するときに確かめる項目
 * （公開の前に確かめる項目の 1・2・3・4・5・7・8）の、すべてにチェックするまで押せない。
 * 公開できない理由（総額・時点・歳出・出典がない）が残っている間は出さない。
 */
function DraftPublishForm({ budgetId }: { budgetId: number }) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  return (
    <ActionForm
      action="/admin/budgets/[id]?publish"
      params={{ id: String(budgetId) }}
      label="公開"
      fields={[CHECKLIST_FIELD]}
      className="w-full space-y-3"
    >
      <ChecklistFieldset
        idPrefix="budget-checklist"
        legend="公開の前に確かめる項目"
        description="保存した内容を、県の資料と照らし合わせて確かめてからチェックします（総額・分野ごとの金額・前の年度の金額を、1つずつ）。すべてにチェックすると公開できます。チェックは保存しません。"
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

/** 予算の公開の状態と、切り替えのボタン。非公開にするときは確認をはさむ。 */
export function BudgetPublishControls({
  budgetId,
  budgetLabel,
  status,
  blockers,
}: {
  budgetId: number;
  budgetLabel: string;
  status: BudgetPublishStatus;
  blockers: string[];
}) {
  return (
    <div className="space-y-3 rounded bg-surface-muted p-3">
      <p className="flex items-center gap-2">
        <span className="text-sm">公開の状態:</span>
        <PublishStatusBadge status={status} />
      </p>
      {status === "published" ? (
        <ActionForm
          action="/admin/budgets/[id]?unpublish"
          params={{ id: String(budgetId) }}
          label="非公開"
          confirm={{
            title: "この当初予算を非公開（下書き）にしますか",
            body: [
              `${budgetLabel}を、公開ページから外します。トップと会期のページの欄も消えます。`,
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
      ) : blockers.length > 0 ? (
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-1 font-bold">
            <CircleAlert aria-hidden="true" className="size-4 text-danger" />
            まだ公開できません
          </p>
          <ul className="list-disc pl-5">
            {blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      ) : (
        <DraftPublishForm budgetId={budgetId} />
      )}
    </div>
  );
}

/** 見てほしいこと（行の合計が総額と合わないなど）。公開はできる。 */
export function BudgetWarnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="budget-warnings-heading"
      className="space-y-2 rounded border border-caution-line bg-caution-surface p-3"
    >
      <h2
        id="budget-warnings-heading"
        className="flex items-center gap-1 font-bold"
      >
        <CircleAlert aria-hidden="true" className="size-4 text-caution" />
        確かめてほしいこと
      </h2>
      <p className="text-sm">
        保存した数字から見つけたことです。公開はできますが、入れ間違いでないか、県の資料と見比べてください。
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </section>
  );
}
