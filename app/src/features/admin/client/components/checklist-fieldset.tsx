import type { ReactNode } from "react";

export type ChecklistOption = {
  /** 送る値（項目の番号など）。 */
  value: string;
  /** 文の前に、薄い色で出す（「1. 事実:」など）。 */
  prefix?: string;
  text: string;
};

/**
 * 確かめる項目のチェックボックスの一覧。チェックの状態は呼ぶ側が持つ
 * （すべてにチェックするまで、ボタンを押せなくするため）。
 * name を渡すと、フォームの値として送る（`checklist[]` など）。
 * 確認の画面のように、フォームの外に置くときは渡さない。
 */
export function ChecklistFieldset({
  idPrefix,
  legend,
  description,
  options,
  name,
  checked,
  onChange,
}: {
  idPrefix: string;
  legend: string;
  description?: ReactNode;
  options: readonly ChecklistOption[];
  name?: string;
  checked: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
}) {
  const remaining = options.filter((option) => !checked.has(option.value));
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">{legend}</legend>
      {description && <p className="text-sm text-ink-muted">{description}</p>}
      <ul className="space-y-1">
        {options.map((option) => {
          const id = `${idPrefix}-${option.value}`;
          return (
            <li key={option.value} className="flex items-start gap-2">
              <input
                id={id}
                type="checkbox"
                name={name}
                value={option.value}
                checked={checked.has(option.value)}
                onChange={(event) => {
                  const next = new Set(checked);
                  if (event.currentTarget.checked) {
                    next.add(option.value);
                  } else {
                    next.delete(option.value);
                  }
                  onChange(next);
                }}
                className="mt-1 size-5 shrink-0"
              />
              <label htmlFor={id} className="leading-relaxed">
                {option.prefix && (
                  <span className="text-sm text-ink-muted">
                    {option.prefix}{" "}
                  </span>
                )}
                {option.text}
              </label>
            </li>
          );
        })}
      </ul>
      <p className="text-sm" aria-live="polite">
        {remaining.length === 0
          ? "すべて確かめました。"
          : `あと${remaining.length}項目です。`}
      </p>
    </fieldset>
  );
}
