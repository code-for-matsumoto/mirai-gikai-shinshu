import { Plus, Save, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  ActionForm,
  buttonClassName,
  FieldError,
  SubmitButton,
  useActionFormState,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import {
  SelectField,
  TextField,
} from "#src/features/admin/client/components/fields.tsx";
import {
  EXPLANATION_ORIGINS,
  type ExplanationLevel,
  type ExplanationOrigin,
  type ExplanationSource,
  MAX_EXPLANATION_SOURCES,
} from "../../shared/types/bill-explanation-values.ts";
import {
  MAX_HEADLINE_LENGTH,
  MAX_SUMMARY_LENGTH,
} from "../../shared/utils/explanation-forms.ts";
import { EXPLANATION_ORIGIN_LABELS } from "../../shared/utils/explanation-labels.ts";
import { MAX_EXPLANATION_BODY_LENGTH } from "../../shared/utils/explanation-markdown.ts";

export type ExplanationEditValues = {
  headline: string;
  summary: string;
  body: string;
  origin: ExplanationOrigin;
  sources: ExplanationSource[];
};

/** 書く量の目安（編集の基準 4.1）。 */
const GUIDES: Record<ExplanationLevel, { summary: string; body: string }> = {
  standard: {
    summary: "2文、80字ほどまで。",
    body: "400〜800字ほど。1文は40字ほどまで。専門の語は言い換えます。",
  },
  detailed: {
    summary: "3文、150字ほどまで。",
    body: "1,200〜3,000字ほど。1文は60字ほどまで。背景・金額の内訳・審議での論点・これからの予定も書きます。",
  },
};

type SourceRow = {
  key: number;
  title: string;
  publisher: string;
  url: string;
  pageUrl: string;
  checkedOn: string;
};

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2 aria-[invalid=true]:border-danger";

function SourceCell({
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

function SourceRowFields({
  index,
  row,
  onRemove,
}: {
  index: number;
  row: SourceRow;
  onRemove: () => void;
}) {
  const { ready } = useActionFormState();
  const prefix = `sources[${index}]`;
  const errorKey = (field: string) => `sources.${index}.${field}`;
  const rowLabel = `出典${index + 1}`;
  const text = (
    field: keyof Omit<SourceRow, "key">,
    label: string,
    type: "text" | "url" | "date" = "text"
  ) => (
    <SourceCell name={errorKey(field)} label={label}>
      {(a11y) => (
        <input
          type={type}
          name={`${prefix}[${field}]`}
          defaultValue={row[field]}
          maxLength={type === "url" ? 2000 : 200}
          aria-label={`${rowLabel}の${label}`}
          className={INPUT_CLASS}
          {...a11y}
        />
      )}
    </SourceCell>
  );
  return (
    <li className="grid gap-2 rounded border border-line p-3 sm:grid-cols-2">
      {text("title", "資料の名前")}
      {text("publisher", "出した者")}
      {text("url", "資料の URL（PDF なら PDF）", "url")}
      {text("pageUrl", "PDF が載っているページの URL", "url")}
      {text("checkedOn", "確かめた日", "date")}
      <div className="sm:self-end">
        <button
          type="button"
          onClick={onRemove}
          disabled={!ready}
          className={buttonClassName("secondary")}
        >
          <Trash2 aria-hidden="true" className="size-4" />
          <span className="sr-only">{rowLabel}を</span>消す
        </button>
      </div>
    </li>
  );
}

function AddSourceButton({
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

function emptyRow(key: number): SourceRow {
  return { key, title: "", publisher: "", url: "", pageUrl: "", checkedOn: "" };
}

/**
 * 解説の書きかけの版の編集。保存しても、公開ページは変わらない
 * （公開ページに出すのは、公開の操作をしたとき）。
 */
export function ExplanationEditForm({
  billId,
  level,
  values,
  published,
}: {
  billId: number;
  level: ExplanationLevel;
  values: ExplanationEditValues | null;
  published: boolean;
}) {
  const initialSources = values?.sources ?? [];
  const [rows, setRows] = useState<SourceRow[]>(() => [
    ...initialSources.map((source, index) => ({
      key: index,
      title: source.title,
      publisher: source.publisher,
      url: source.url,
      pageUrl: source.pageUrl ?? "",
      checkedOn: source.checkedOn,
    })),
    // JavaScript が動かなくても1件は足せるように、空の行を1つ置いておく。
    emptyRow(initialSources.length),
  ]);
  const [nextKey, setNextKey] = useState(initialSources.length + 1);
  const guide = GUIDES[level];

  return (
    <ActionForm
      action="/admin/bills/[id]/explanations/[level]?save"
      params={{ id: String(billId), level }}
      label="解説の編集"
      fields={["headline", "summary", "body", "origin", "sources"]}
      className="space-y-4"
    >
      <TextField
        id="explanation-headline"
        name="headline"
        label="見出し"
        defaultValue={values?.headline ?? null}
        required
        maxLength={MAX_HEADLINE_LENGTH}
        hint="25字ほどまで。何が変わるかを書きます（件名をそのまま使わない）。"
      />
      <TextField
        id="explanation-summary"
        name="summary"
        label="要約"
        defaultValue={values?.summary ?? null}
        required
        maxLength={MAX_SUMMARY_LENGTH}
        multiline
        hint={guide.summary}
      />
      <TextField
        id="explanation-body"
        name="body"
        label="本文（Markdown）"
        defaultValue={values?.body ?? null}
        required
        maxLength={MAX_EXPLANATION_BODY_LENGTH}
        multiline
        rows={16}
        hint={
          <>
            {guide.body}
            見出しは「## 」「### 」、箇条書きは「-
            」、強調は「**語**」、リンクは「[文字](https://…)」で書きます。表も書けます。HTML
            と画像は出ません。用語集へは「[可決](/glossary#kaketsu)」のようにリンクします。
          </>
        }
      />
      <SelectField
        id="explanation-origin"
        name="origin"
        label="どう作ったか"
        defaultValue={values?.origin ?? "human"}
        options={EXPLANATION_ORIGINS.map((origin) => ({
          value: origin,
          label: EXPLANATION_ORIGIN_LABELS[origin],
        }))}
        hint="公開ページの解説の終わりに、AI が下書きしたかどうかを出します。"
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">出典</legend>
        <p className="text-sm text-ink-muted">
          資料の名前・出した者（長野県議会事務局、長野県〇〇部
          など）・リンク・確かめた日を書きます。PDF は、載っているページの URL
          も入れます。すべて空の行は保存しません。
        </p>
        <FieldError name="sources" />
        <ol className="space-y-2">
          {rows.map((row, index) => (
            <SourceRowFields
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
        <AddSourceButton
          disabled={rows.length >= MAX_EXPLANATION_SOURCES}
          onAdd={() => {
            setRows((current) => [...current, emptyRow(nextKey)]);
            setNextKey((key) => key + 1);
          }}
        />
      </fieldset>

      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        {published ? "保存する（公開ページはまだ変わりません）" : "保存する"}
      </SubmitButton>
    </ActionForm>
  );
}
