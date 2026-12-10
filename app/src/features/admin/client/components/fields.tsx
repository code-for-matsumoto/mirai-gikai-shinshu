import type { ReactNode } from "react";
import { FieldError, useFieldA11y } from "./action-form.tsx";

/**
 * 管理画面のフォームの欄。ラベル・補足・入力の誤りを、欄と結びつけて出す。
 * 入力は非制御にする（画面の JavaScript が動き出す前に入れた値も、送るときに読める）。
 */

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger";

function FieldFrame({
  id,
  label,
  hint,
  name,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-bold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {children}
      <FieldError name={name} />
    </div>
  );
}

/** 補足があれば、誤りの文と並べて aria-describedby に入れる。 */
function describedBy(errorId: string, id: string, hint?: ReactNode): string {
  return hint ? `${id}-hint ${errorId}` : errorId;
}

export function TextField({
  id,
  name,
  label,
  defaultValue,
  hint,
  required,
  type = "text",
  maxLength,
  multiline,
  rows = 3,
  inputMode,
  autoComplete,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string | number | null;
  hint?: ReactNode;
  required?: boolean;
  type?: "text" | "url" | "date" | "email" | "password";
  maxLength?: number;
  multiline?: boolean;
  /** 複数行のときの行の数。 */
  rows?: number;
  inputMode?: "numeric";
  autoComplete?: string;
}) {
  const a11y = useFieldA11y(name);
  const common = {
    id,
    name,
    required,
    maxLength,
    defaultValue: defaultValue ?? "",
    className: INPUT_CLASS,
    "aria-invalid": a11y["aria-invalid"],
    "aria-describedby": describedBy(a11y["aria-describedby"], id, hint),
  };
  return (
    <FieldFrame id={id} label={label} hint={hint} name={name}>
      {multiline ? (
        <textarea rows={rows} {...common} />
      ) : (
        <input
          type={type}
          inputMode={inputMode}
          autoComplete={autoComplete}
          {...common}
        />
      )}
    </FieldFrame>
  );
}

export function SelectField({
  id,
  name,
  label,
  defaultValue,
  options,
  hint,
  emptyLabel,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string | number | null;
  options: { value: string | number; label: string }[];
  hint?: ReactNode;
  /** 空を選べるときの、空の選択肢の文。 */
  emptyLabel?: string;
}) {
  const a11y = useFieldA11y(name);
  return (
    <FieldFrame id={id} label={label} hint={hint} name={name}>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue ?? ""}
        className={INPUT_CLASS}
        aria-invalid={a11y["aria-invalid"]}
        aria-describedby={describedBy(a11y["aria-describedby"], id, hint)}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldFrame>
  );
}
