import type { MinutesSource } from "../../shared/types/question-summary-values.ts";
import { FormCell, INPUT_CLASS } from "./form-cell.tsx";

type Field = keyof MinutesSource;

const FIELDS: {
  field: Field;
  label: string;
  type: "text" | "url" | "date" | "number";
}[] = [
  { field: "title", label: "会議録の名前", type: "text" },
  { field: "url", label: "会議録の PDF の URL", type: "url" },
  { field: "pageUrl", label: "PDF が載っているページの URL", type: "url" },
  { field: "pdfPageFrom", label: "PDF のページ（はじめ）", type: "number" },
  { field: "pdfPageTo", label: "PDF のページ（おわり）", type: "number" },
  { field: "checkedOn", label: "確かめた日", type: "date" },
];

/**
 * 会議録の出典の欄（`source[title]` など）。要約の編集と、AI に作らせるフォームで使う。
 * ページは、PDF のビューアーで開いたときのページ（印刷された「― 237 ―」の番号ではない）。
 */
export function MinutesSourceFields({
  idPrefix,
  values,
}: {
  idPrefix: string;
  values: MinutesSource | null;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">会議録の出典</legend>
      <p className="text-sm text-ink-muted">
        県議会の「本会議の会議録」のページ（
        <span className="break-all">
          https://www.pref.nagano.lg.jp/gikai/giji/kaigiroku/pdf.html
        </span>
        ）から、その日の会議録の PDF を開きます。名前は「令和8年9月定例会
        第4号（10月1日）会議録」のように書きます。ページは、PDF
        のビューアーのページ番号（紙面の「― 237
        ―」の番号ではありません）で、その議員の質問が始まるページと、答弁が終わるページです。
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {FIELDS.map(({ field, label, type }) => (
          <FormCell
            key={field}
            name={`source.${field}`}
            label={label}
            className={field === "title" ? "sm:col-span-2" : undefined}
          >
            {(a11y) => (
              <input
                id={`${idPrefix}-${field}`}
                type={type}
                name={`source[${field}]`}
                defaultValue={values?.[field] ?? ""}
                maxLength={type === "url" ? 2000 : 200}
                min={type === "number" ? 1 : undefined}
                inputMode={type === "number" ? "numeric" : undefined}
                aria-label={label}
                className={INPUT_CLASS}
                {...a11y}
              />
            )}
          </FormCell>
        ))}
      </div>
    </fieldset>
  );
}
