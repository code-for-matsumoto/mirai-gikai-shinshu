import { Plus, Sparkles, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  ActionForm,
  buttonClassName,
  FieldError,
  SubmitButton,
  useActionFormState,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import {
  MAX_AI_DRAFT_SOURCE_TEXT_LENGTH,
  MAX_AI_DRAFT_SOURCES,
  MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH,
} from "../../shared/types/ai-draft-values.ts";

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2 aria-[invalid=true]:border-danger";

function Cell({
  name,
  label,
  className,
  children,
}: {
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

/**
 * 出典（資料）1件の欄。名前・出した者・URL・確かめた日と、本文（貼った文）。
 * まとめて作らせるフォームでも使う（textLabel と maxTextLength を変える）。
 */
export function SourceRowFields({
  index,
  removable,
  onRemove,
  maxTextLength = MAX_AI_DRAFT_SOURCE_TEXT_LENGTH,
  textLabel = "資料の本文（議案に関わる部分を貼る）",
  textRows = 8,
}: {
  index: number;
  removable: boolean;
  onRemove: () => void;
  maxTextLength?: number;
  textLabel?: string;
  textRows?: number;
}) {
  const { ready } = useActionFormState();
  const prefix = `sources[${index}]`;
  const errorKey = (field: string) => `sources.${index}.${field}`;
  const heading = `出典${index + 1}`;
  // 同じ画面に、解説の編集フォームの「出典1の資料の名前」などの欄もある。読み上げと
  // 通しのテストで取り違えないよう、こちらの欄の名前には「AI に渡す」を付ける。
  const rowLabel = `AI に渡す${heading}`;
  const input = (
    field: "title" | "publisher" | "url" | "pageUrl" | "checkedOn",
    label: string,
    type: "text" | "url" | "date" = "text"
  ) => (
    <Cell name={errorKey(field)} label={label}>
      {(a11y) => (
        <input
          type={type}
          name={`${prefix}[${field}]`}
          maxLength={type === "url" ? 2000 : 200}
          aria-label={`${rowLabel}の${label}`}
          className={INPUT_CLASS}
          {...a11y}
        />
      )}
    </Cell>
  );
  return (
    <li className="space-y-2 rounded border border-line p-3">
      <p className="text-sm font-bold">{heading}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {input("title", "資料の名前")}
        {input("publisher", "出した者")}
        {input("url", "資料の URL（PDF なら PDF）", "url")}
        {input("pageUrl", "PDF が載っているページの URL", "url")}
        {input("checkedOn", "確かめた日", "date")}
      </div>
      <Cell name={errorKey("text")} label={textLabel}>
        {(a11y) => (
          <textarea
            name={`${prefix}[text]`}
            rows={textRows}
            maxLength={maxTextLength}
            aria-label={`${rowLabel}の資料の本文`}
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </Cell>
      {removable && (
        <button
          type="button"
          onClick={onRemove}
          disabled={!ready}
          className={buttonClassName("secondary")}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <span className="sr-only">{rowLabel}を</span>消す
        </button>
      )}
    </li>
  );
}

export function AddSourceButton({
  disabled,
  onAdd,
}: {
  disabled: boolean;
  onAdd: () => void;
}) {
  const { ready } = useActionFormState();
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={!ready || disabled}
      className={buttonClassName("secondary")}
    >
      <Plus aria-hidden="true" className="size-4" />
      出典を足す
    </button>
  );
}

/**
 * AI に下書きを作らせるフォーム。出典ごとに、解説の出典になる情報と、資料の本文（貼った文）を
 * 受け取る。本文は下書きを作る間だけ使い、終わったら消す。
 */
export function AiDraftStartForm({
  billId,
  level,
}: {
  billId: number;
  level: ExplanationLevel;
}) {
  // JavaScript が動かなくても1件は送れるように、行を1つ置いておく。
  const [keys, setKeys] = useState<number[]>([0]);
  const [nextKey, setNextKey] = useState(1);
  return (
    <ActionForm
      action="/admin/bills/[id]/explanations/[level]?startAiDraft"
      params={{ id: String(billId), level }}
      label="AI の下書き"
      fields={["sources"]}
      className="space-y-3"
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">下書きのもとにする資料</legend>
        <p className="text-sm text-ink-muted">
          県の資料（知事の議案説明要旨、予算の資料、条例案など）のうち、この議案に関わる部分を、PDF
          や Web ページから写して貼ります。1件
          {MAX_AI_DRAFT_SOURCE_TEXT_LENGTH.toLocaleString("ja-JP")}
          字まで、合わせて
          {MAX_AI_DRAFT_TOTAL_SOURCE_TEXT_LENGTH.toLocaleString("ja-JP")}
          字まで。会期・番号・件名・議決などの議案の基本情報は、貼らなくても渡します。
        </p>
        <FieldError name="sources" />
        <ol className="space-y-2">
          {keys.map((key, index) => (
            <SourceRowFields
              key={key}
              index={index}
              removable={keys.length > 1}
              onRemove={() =>
                setKeys((current) => current.filter((item) => item !== key))
              }
            />
          ))}
        </ol>
        <AddSourceButton
          disabled={keys.length >= MAX_AI_DRAFT_SOURCES}
          onAdd={() => {
            setKeys((current) => [...current, nextKey]);
            setNextKey((value) => value + 1);
          }}
        />
      </fieldset>
      <SubmitButton variant="primary">
        <Sparkles aria-hidden="true" className="size-4" />
        AI に下書きを作らせる（ふつう・くわしくの両方）
      </SubmitButton>
    </ActionForm>
  );
}
