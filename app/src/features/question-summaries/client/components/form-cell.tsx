import type { ReactNode } from "react";
import {
  FieldError,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";

export const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2 aria-[invalid=true]:border-danger";

/**
 * 行の中の1つの欄（見えるラベル・入力・欄ごとの誤り）。入力には aria-label で
 * 「項目1の見出し」のような、行まで含めた名前を付ける。
 */
export function FormCell({
  name,
  label,
  className,
  children,
}: {
  /** 誤りを引く鍵（`items.0.heading`）。 */
  name: string;
  label: string;
  className?: string;
  children: (a11y: ReturnType<typeof useFieldA11y>) => ReactNode;
}) {
  const a11y = useFieldA11y(name);
  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <span className="block text-xs text-ink-muted" aria-hidden="true">
        {label}
      </span>
      {children(a11y)}
      <FieldError name={name} />
    </div>
  );
}
