import { useEffect, useId, useRef, useState } from "react";
import {
  type ChecklistOption,
  ChecklistFieldset,
} from "./checklist-fieldset.tsx";

export type ConfirmOptions = {
  title: string;
  /** 何が起きるかの説明。1行ずつ段落にする。 */
  body: string[];
  confirmLabel: string;
  /** 取り消しにくい操作なら danger（確かめるボタンを赤の枠にする）。 */
  tone?: "danger" | "default";
  /**
   * 確かめる項目。渡すと、すべてにチェックするまで確かめるボタンを押せない。
   * チェックした値を、name の欄として送る値に足す（チェックの状態は保存しない）。
   */
  checklist?: {
    name: string;
    legend: string;
    options: readonly ChecklistOption[];
  };
};

/**
 * 送る前の確認。ブラウザの <dialog> をモーダルで開く（フォーカスを中に閉じ込め、
 * Esc で閉じられる）。最初のフォーカスは「やめる」に置く（Enter の押しまちがいで
 * 進まないようにするため）。
 * options.checklist があれば、確かめる項目を出し、チェックした値を onConfirm に渡す。
 */
export function ConfirmDialog({
  options,
  onConfirm,
  onCancel,
}: {
  options: ConfirmOptions;
  onConfirm: (checked: string[]) => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const checklistId = useId();
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const checklist = options.checklist;
  const allChecked =
    !checklist ||
    checklist.options.every((option) => checked.has(option.value));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const opener = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      // 閉じたら、開いたボタンにフォーカスを戻す。
      if (opener instanceof HTMLElement) {
        opener.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded border border-line-strong bg-surface p-5 text-ink backdrop:bg-ink/40"
    >
      <h2 id={titleId} className="text-lg font-bold">
        {options.title}
      </h2>
      <div id={bodyId} className="mt-3 space-y-2 text-sm">
        {options.body.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {checklist && (
        <div className="mt-4">
          <ChecklistFieldset
            idPrefix={checklistId}
            legend={checklist.legend}
            options={checklist.options}
            checked={checked}
            onChange={setChecked}
          />
        </div>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          ref={cancelRef}
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded border border-line-strong px-4 py-2 text-sm"
        >
          やめる
        </button>
        <button
          type="button"
          onClick={() => onConfirm([...checked])}
          disabled={!allChecked}
          className={
            options.tone === "danger"
              ? "inline-flex min-h-11 items-center rounded border border-danger bg-danger px-4 py-2 text-sm font-bold text-primary-ink disabled:cursor-not-allowed disabled:opacity-60"
              : "inline-flex min-h-11 items-center rounded bg-brand-gradient px-4 py-2 text-sm font-bold text-primary-ink disabled:cursor-not-allowed disabled:opacity-60"
          }
        >
          {options.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
