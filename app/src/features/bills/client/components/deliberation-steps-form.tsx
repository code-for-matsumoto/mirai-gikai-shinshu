import { Plus, Save, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  ActionForm,
  buttonClassName,
  FieldError,
  SubmitButton,
  useActionFormState as useFormState,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import {
  BILL_DELIBERATION_STEPS,
  BILL_RESULTS,
  type BillDeliberationStep,
  type BillResult,
} from "../../shared/types/bill-values.ts";
import {
  BILL_DELIBERATION_STEP_LABELS,
  BILL_RESULT_LABELS,
} from "../../shared/utils/bill-labels.ts";
import { MAX_DELIBERATION_STEPS } from "../../shared/utils/bill-edit-form.ts";

type StepRow = {
  key: number;
  step: BillDeliberationStep | null;
  occurredOn: string | null;
  committeeName: string | null;
  result: BillResult | null;
};

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2 aria-[invalid=true]:border-danger";

function StepCell({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: (a11y: ReturnType<typeof useFieldA11y>) => ReactNode;
}) {
  const a11y = useFieldA11y(name);
  return (
    <div className="space-y-1">
      <span className="block text-xs text-ink-muted" aria-hidden="true">
        {label}
      </span>
      {children(a11y)}
      <FieldError name={name} />
    </div>
  );
}

function StepRowFields({
  index,
  row,
  onRemove,
}: {
  index: number;
  row: StepRow;
  onRemove: () => void;
}) {
  const { ready } = useFormState();
  const prefix = `steps[${index}]`;
  const errorKey = (field: string) => `steps.${index}.${field}`;
  const rowLabel = `${index + 1}行目`;
  return (
    <li className="grid gap-2 rounded border border-line p-3 sm:grid-cols-[9rem_10rem_1fr_9rem_auto] sm:items-start">
      <StepCell name={errorKey("step")} label="段階">
        {(a11y) => (
          <select
            name={`${prefix}[step]`}
            defaultValue={row.step ?? ""}
            aria-label={`${rowLabel}の段階`}
            className={INPUT_CLASS}
            {...a11y}
          >
            <option value="">（選ぶ）</option>
            {BILL_DELIBERATION_STEPS.map((step) => (
              <option key={step} value={step}>
                {BILL_DELIBERATION_STEP_LABELS[step]}
              </option>
            ))}
          </select>
        )}
      </StepCell>
      <StepCell name={errorKey("occurredOn")} label="日付">
        {(a11y) => (
          <input
            type="date"
            name={`${prefix}[occurredOn]`}
            defaultValue={row.occurredOn ?? ""}
            aria-label={`${rowLabel}の日付`}
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </StepCell>
      <StepCell
        name={errorKey("committeeName")}
        label="委員会（付託・委員会採決）"
      >
        {(a11y) => (
          <input
            type="text"
            name={`${prefix}[committeeName]`}
            defaultValue={row.committeeName ?? ""}
            maxLength={100}
            aria-label={`${rowLabel}の委員会`}
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </StepCell>
      <StepCell name={errorKey("result")} label="結果（採決）">
        {(a11y) => (
          <select
            name={`${prefix}[result]`}
            defaultValue={row.result ?? ""}
            aria-label={`${rowLabel}の結果`}
            className={INPUT_CLASS}
            {...a11y}
          >
            <option value="">（なし）</option>
            {BILL_RESULTS.map((result) => (
              <option key={result} value={result}>
                {BILL_RESULT_LABELS[result]}
              </option>
            ))}
          </select>
        )}
      </StepCell>
      <button
        type="button"
        onClick={onRemove}
        disabled={!ready}
        className={`${buttonClassName("secondary")} sm:mt-5`}
      >
        <Trash2 aria-hidden="true" className="size-4" />
        <span className="sr-only">{rowLabel}を</span>消す
      </button>
    </li>
  );
}

/**
 * 審議の経過（上程・委員会付託・委員会採決・本会議採決）の編集。
 * 保存すると、並んでいる行で置き換える。すべて空の行は無視する。
 */
export function DeliberationStepsForm({
  billId,
  steps,
}: {
  billId: number;
  steps: Omit<StepRow, "key">[];
}) {
  const [rows, setRows] = useState<StepRow[]>(() => [
    ...steps.map((step, index) => ({ ...step, key: index })),
    // JavaScript が動かなくても1行は足せるように、空の行を1つ置いておく。
    {
      key: steps.length,
      step: null,
      occurredOn: null,
      committeeName: null,
      result: null,
    },
  ]);
  const [nextKey, setNextKey] = useState(steps.length + 1);

  return (
    <ActionForm
      action="/admin/bills/[id]?saveSteps"
      params={{ id: String(billId) }}
      label="審議の経過"
      fields={["steps"]}
      className="space-y-3"
    >
      <FieldError name="steps" />
      <ol className="space-y-2">
        {rows.map((row, index) => (
          <StepRowFields
            key={row.key}
            index={index}
            row={row}
            onRemove={() =>
              setRows((current) =>
                current.filter((item) => item.key !== row.key)
              )
            }
          />
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <AddRowButton
          disabled={rows.length >= MAX_DELIBERATION_STEPS}
          onAdd={() => {
            setRows((current) => [
              ...current,
              {
                key: nextKey,
                step: null,
                occurredOn: null,
                committeeName: null,
                result: null,
              },
            ]);
            setNextKey((key) => key + 1);
          }}
        />
        <SubmitButton variant="primary">
          <Save aria-hidden="true" className="size-4" />
          審議の経過を保存する
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

function AddRowButton({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: () => void;
}) {
  const { ready } = useFormState();
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={!ready || disabled}
      className={buttonClassName("secondary")}
    >
      <Plus aria-hidden="true" className="size-4" />
      行を足す
    </button>
  );
}
