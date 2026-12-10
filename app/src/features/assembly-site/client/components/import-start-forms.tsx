import { Play } from "lucide-react";
import { useId } from "react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import {
  formatJapaneseEraYear,
  toJapaneseEraYear,
} from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { ASSEMBLY_SESSION_KINDS } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { ASSEMBLY_SESSION_KIND_LABELS } from "#src/features/assembly-sessions/shared/utils/assembly-session-labels.ts";
import { MAX_IMPORT_TERMS } from "../../shared/utils/import-terms-form.ts";

const SELECT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-1.5 py-2 aria-[invalid=true]:border-danger";
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

function yearLabel(year: number): string {
  const era = toJapaneseEraYear(`${year}-12-31`);
  return era ? formatJapaneseEraYear(era) : `${year}年`;
}

function TermRow({ index, years }: { index: number; years: number[] }) {
  const prefix = `terms[${index}]`;
  const kindA11y = useFieldA11y(`terms.${index}.kind`);
  const yearA11y = useFieldA11y(`terms.${index}.year`);
  const monthA11y = useFieldA11y(`terms.${index}.month`);
  const legendId = useId();
  return (
    <fieldset
      aria-labelledby={legendId}
      className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-start gap-2"
    >
      <span id={legendId} className="pt-3 text-sm text-ink-muted">
        {index + 1}
        <span className="sr-only">つ目の会期</span>
      </span>
      <div>
        <select
          name={`${prefix}[kind]`}
          defaultValue="regular"
          aria-label={`${index + 1}つ目の会期の種別`}
          className={SELECT_CLASS}
          {...kindA11y}
        >
          {ASSEMBLY_SESSION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {ASSEMBLY_SESSION_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
        <FieldError name={`terms.${index}.kind`} />
      </div>
      <div>
        <select
          name={`${prefix}[year]`}
          defaultValue={years[0]}
          aria-label={`${index + 1}つ目の会期の年`}
          className={SELECT_CLASS}
          {...yearA11y}
        >
          {years.map((year) => (
            <option key={year} value={year}>
              {yearLabel(year)}
            </option>
          ))}
        </select>
        <FieldError name={`terms.${index}.year`} />
      </div>
      <div>
        <select
          name={`${prefix}[month]`}
          defaultValue=""
          aria-label={`${index + 1}つ目の会期の月`}
          className={SELECT_CLASS}
          {...monthA11y}
        >
          <option value="">（月）</option>
          {MONTHS.map((month) => (
            <option key={month} value={month}>
              {month}月
            </option>
          ))}
        </select>
        <FieldError name={`terms.${index}.month`} />
      </div>
    </fieldset>
  );
}

/**
 * 取り込みを手で起動するフォーム。「開会中の会期を読む」と「会期を指定して読む」。
 * 実行中は、ボタンを押せなくする（サーバーの側でも、実行中なら起動しない）。
 */
export function ImportStartForms({
  running,
  years,
}: {
  running: boolean;
  years: number[];
}) {
  return (
    <div className="grid gap-6 md:grid-cols-[2fr_3fr]">
      <section
        aria-labelledby="import-current-heading"
        className="space-y-3 rounded border border-line p-4"
      >
        <h2 id="import-current-heading" className="font-bold">
          開会中の会期を読む
        </h2>
        <p className="text-sm text-ink-muted">
          定期実行（毎日7時と17時）と同じものです。開会中と閉会から60日以内の会期、一覧に新しく出た会期を読みます。
        </p>
        <ActionForm action="/admin/imports?startCurrent" label="取り込み">
          <fieldset disabled={running}>
            <SubmitButton variant="primary">
              <Play aria-hidden="true" className="size-4" />
              開会中の会期を読む
            </SubmitButton>
          </fieldset>
        </ActionForm>
      </section>

      <section
        aria-labelledby="import-terms-heading"
        className="space-y-3 rounded border border-line p-4"
      >
        <h2 id="import-terms-heading" className="font-bold">
          会期を指定して読む
        </h2>
        <p className="text-sm text-ink-muted">
          過去の定例会を1回だけ取り込むときに使います。{MAX_IMPORT_TERMS}
          つまで指定できます。月を選んだ行だけを読みます。
        </p>
        <ActionForm
          action="/admin/imports?startTerms"
          label="会期を指定して読む"
          fields={["terms"]}
          className="space-y-3"
        >
          <fieldset disabled={running} className="space-y-2">
            <FieldError name="terms" />
            {Array.from({ length: MAX_IMPORT_TERMS }, (_, index) => (
              // 行は固定の数なので、順番を key にしてよい。
              // biome-ignore lint/suspicious/noArrayIndexKey: 行は増減しない
              <TermRow key={index} index={index} years={years} />
            ))}
            <SubmitButton variant="primary">
              <Play aria-hidden="true" className="size-4" />
              指定した会期を読む
            </SubmitButton>
          </fieldset>
        </ActionForm>
      </section>
    </div>
  );
}
