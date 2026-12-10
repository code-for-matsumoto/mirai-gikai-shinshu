import { Save } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import { ChecklistFieldset } from "#src/features/admin/client/components/checklist-fieldset.tsx";
import {
  SelectField,
  TextField,
} from "#src/features/admin/client/components/fields.tsx";
import { BUDGET_PUBLISH_CHECKLIST } from "#src/features/bill-explanations/shared/data/publish-checklist.ts";
import {
  CHECKLIST_FIELD,
  toChecklistOptions,
} from "#src/features/bill-explanations/shared/utils/publish-checklist-field.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import type {
  AdminBudgetEditData,
  LineFormRow,
  ProjectFormRow,
  SourceFormRow,
} from "../../server/services/admin-budget-pages.ts";
import {
  BUDGET_PROJECT_KINDS,
  BUDGET_STAGES,
  BUDGET_TEXT_LIMITS,
} from "../../shared/types/budget-values.ts";
import {
  BUDGET_AS_OF_HINT,
  BUDGET_PROJECT_KIND_LABELS,
  BUDGET_STAGE_LABELS,
} from "../../shared/utils/budget-labels.ts";

/*
 * 当初予算の編集のフォーム。1つのフォームで、すべての欄を保存する。
 * 行（歳出・歳入・主な事業・出典）は、空の行を先に出しておく（画面の JavaScript がなくても
 * 行を足して送れるように）。すべての欄が空の行は、保存のときに無視する。
 * 公開している予算を保存すると、公開ページもすぐに変わるので、確かめる項目のチェックを求める。
 */

const CHECKLIST_OPTIONS = toChecklistOptions(BUDGET_PUBLISH_CHECKLIST);

const FORM_FIELDS = [
  "fiscalYear",
  "stage",
  "asOfDate",
  "totalThousandYen",
  "previousTotalThousandYen",
  "note",
  "sessionId",
  "expenditures",
  "revenues",
  "projects",
  "sources",
  "billIds",
  CHECKLIST_FIELD,
];

const CELL_INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-2 py-2 aria-[invalid=true]:border-danger";

/** 行の中の1つの欄。見出しは画面では行の上に出し、読み上げでは欄の名前（aria-label）で伝える。 */
function RowCell({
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
      <span
        className="block text-xs text-ink-muted sm:hidden"
        aria-hidden="true"
      >
        {label}
      </span>
      {children(a11y)}
      <FieldError name={name} />
    </div>
  );
}

/** 行の並びの上に出す見出し（幅の広い画面だけ。狭い画面では欄ごとに出す）。 */
function RowHeader({
  columns,
  className,
}: {
  columns: string[];
  className: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`hidden gap-2 px-1 text-xs text-ink-muted sm:grid ${className}`}
    >
      {columns.map((column) => (
        <span key={column}>{column}</span>
      ))}
    </div>
  );
}

const LINE_GRID = "sm:grid-cols-[2.5rem_1fr_11rem_11rem]";

function LineRows({
  field,
  title,
  rows,
}: {
  field: "expenditures" | "revenues";
  title: string;
  rows: LineFormRow[];
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">{title}</legend>
      <FieldError name={field} />
      <RowHeader
        columns={["", "名前", "金額（千円）", "前の年度の金額（千円）"]}
        className={LINE_GRID}
      />
      <ol className="space-y-2">
        {rows.map((row, index) => {
          const prefix = `${field}[${index}]`;
          const errorKey = (name: string) => `${field}.${index}.${name}`;
          const rowLabel = `${title}の${index + 1}行目`;
          return (
            <li
              // 行は並べ替えないので、位置をキーにする。
              // biome-ignore lint/suspicious/noArrayIndexKey: 行の位置そのものが識別子
              key={index}
              className={`grid gap-2 rounded border border-line p-2 sm:items-start sm:border-0 sm:p-0 ${LINE_GRID}`}
            >
              <span className="pt-2 text-sm text-ink-muted tabular-nums">
                {index + 1}
              </span>
              <RowCell name={errorKey("name")} label="名前">
                {(a11y) => (
                  <input
                    type="text"
                    name={`${prefix}[name]`}
                    defaultValue={row.name}
                    maxLength={BUDGET_TEXT_LIMITS.lineName}
                    aria-label={`${rowLabel}の名前`}
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  />
                )}
              </RowCell>
              <RowCell
                name={errorKey("amountThousandYen")}
                label="金額（千円）"
              >
                {(a11y) => (
                  <input
                    type="text"
                    inputMode="numeric"
                    name={`${prefix}[amountThousandYen]`}
                    defaultValue={row.amountThousandYen}
                    aria-label={`${rowLabel}の金額（千円）`}
                    className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                    {...a11y}
                  />
                )}
              </RowCell>
              <RowCell
                name={errorKey("previousAmountThousandYen")}
                label="前の年度の金額（千円）"
              >
                {(a11y) => (
                  <input
                    type="text"
                    inputMode="numeric"
                    name={`${prefix}[previousAmountThousandYen]`}
                    defaultValue={row.previousAmountThousandYen}
                    aria-label={`${rowLabel}の前の年度の金額（千円）`}
                    className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                    {...a11y}
                  />
                )}
              </RowCell>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

const PROJECT_GRID = "sm:grid-cols-[2.5rem_1fr_9rem_9rem]";

function ProjectRows({ rows }: { rows: ProjectFormRow[] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">主な事業</legend>
      <p className="text-sm text-ink-muted">
        資料の「新規」「拡充」の印の付いた事業から、暮らしに関わりの大きいものを選びます。説明は、県の資料の文を写さず、
        {BUDGET_TEXT_LIMITS.projectDescription}
        文字までの自分たちの言葉で書きます。資料に事業ごとの金額がなければ、金額は空のままにします。
      </p>
      <FieldError name="projects" />
      <ol className="space-y-3">
        {rows.map((row, index) => {
          const prefix = `projects[${index}]`;
          const errorKey = (name: string) => `projects.${index}.${name}`;
          const rowLabel = `主な事業の${index + 1}行目`;
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 行の位置そのものが識別子
              key={index}
              className={`grid gap-2 rounded border border-line p-2 ${PROJECT_GRID}`}
            >
              <span className="pt-2 text-sm text-ink-muted tabular-nums">
                {index + 1}
              </span>
              <RowCell name={errorKey("name")} label="事業の名前">
                {(a11y) => (
                  <input
                    type="text"
                    name={`${prefix}[name]`}
                    defaultValue={row.name}
                    maxLength={BUDGET_TEXT_LIMITS.projectName}
                    aria-label={`${rowLabel}の事業の名前`}
                    placeholder="事業の名前"
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  />
                )}
              </RowCell>
              <RowCell name={errorKey("kind")} label="区分">
                {(a11y) => (
                  <select
                    name={`${prefix}[kind]`}
                    defaultValue={row.kind}
                    aria-label={`${rowLabel}の区分`}
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  >
                    <option value="">（区分）</option>
                    {BUDGET_PROJECT_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {BUDGET_PROJECT_KIND_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                )}
              </RowCell>
              <RowCell
                name={errorKey("amountThousandYen")}
                label="金額（千円）"
              >
                {(a11y) => (
                  <input
                    type="text"
                    inputMode="numeric"
                    name={`${prefix}[amountThousandYen]`}
                    defaultValue={row.amountThousandYen}
                    aria-label={`${rowLabel}の金額（千円。なければ空）`}
                    placeholder="金額（千円）"
                    className={`${CELL_INPUT_CLASS} text-right tabular-nums`}
                    {...a11y}
                  />
                )}
              </RowCell>
              <div className="sm:col-span-3 sm:col-start-2">
                <RowCell name={errorKey("description")} label="ひとことの説明">
                  {(a11y) => (
                    <textarea
                      rows={2}
                      name={`${prefix}[description]`}
                      defaultValue={row.description}
                      maxLength={BUDGET_TEXT_LIMITS.projectDescription}
                      aria-label={`${rowLabel}のひとことの説明`}
                      placeholder="ひとことの説明（自分たちの言葉で）"
                      className={CELL_INPUT_CLASS}
                      {...a11y}
                    />
                  )}
                </RowCell>
              </div>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

const SOURCE_GRID = "sm:grid-cols-[2.5rem_1fr_1fr_10rem]";

function SourceRows({ rows }: { rows: SourceFormRow[] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">出典</legend>
      <p className="text-sm text-ink-muted">
        数字を写した県の資料（ページか
        PDF）。公開ページに、資料の名前・リンク・確かめた日を出します。
      </p>
      <FieldError name="sources" />
      <RowHeader
        columns={["", "資料の名前", "URL（https://）", "確かめた日"]}
        className={SOURCE_GRID}
      />
      <ol className="space-y-2">
        {rows.map((row, index) => {
          const prefix = `sources[${index}]`;
          const errorKey = (name: string) => `sources.${index}.${name}`;
          const rowLabel = `出典の${index + 1}行目`;
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 行の位置そのものが識別子
              key={index}
              className={`grid gap-2 rounded border border-line p-2 sm:items-start sm:border-0 sm:p-0 ${SOURCE_GRID}`}
            >
              <span className="pt-2 text-sm text-ink-muted tabular-nums">
                {index + 1}
              </span>
              <RowCell name={errorKey("title")} label="資料の名前">
                {(a11y) => (
                  <input
                    type="text"
                    name={`${prefix}[title]`}
                    defaultValue={row.title}
                    maxLength={BUDGET_TEXT_LIMITS.sourceTitle}
                    aria-label={`${rowLabel}の資料の名前`}
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  />
                )}
              </RowCell>
              <RowCell name={errorKey("url")} label="URL（https://）">
                {(a11y) => (
                  <input
                    type="url"
                    name={`${prefix}[url]`}
                    defaultValue={row.url}
                    aria-label={`${rowLabel}の URL`}
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  />
                )}
              </RowCell>
              <RowCell name={errorKey("checkedOn")} label="確かめた日">
                {(a11y) => (
                  <input
                    type="date"
                    name={`${prefix}[checkedOn]`}
                    defaultValue={row.checkedOn}
                    aria-label={`${rowLabel}の確かめた日`}
                    className={CELL_INPUT_CLASS}
                    {...a11y}
                  />
                )}
              </RowCell>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

function BillChoices({ bills }: { bills: AdminBudgetEditData["bills"] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-bold">関係する議案</legend>
      <p className="text-sm text-ink-muted">
        この年度の予算を審議する会期の、種類が「予算」の議案です（下書きも出ます。公開ページには、公開している議案だけが出ます）。当初予算の議案に加えて、同じ会期の補正予算の議案も選べます。
      </p>
      <FieldError name="billIds" />
      {bills.length === 0 ? (
        <p className="text-sm">
          候補の議案がありません。会期を取り込み、議案の種類を「予算」にすると、ここに出ます。
        </p>
      ) : (
        <ul className="space-y-1">
          {bills.map((bill) => (
            <li key={bill.id}>
              <label className="flex min-h-11 items-start gap-2 py-1">
                <input
                  type="checkbox"
                  name="billIds[]"
                  value={bill.id}
                  defaultChecked={bill.linked}
                  className="mt-1 size-5 shrink-0"
                />
                <span className="space-x-2">
                  <span className="text-sm text-ink-muted">
                    {bill.sessionName} {bill.numberLabel}
                  </span>
                  <span>{bill.title}</span>
                  <PublishStatusBadge status={bill.publishStatus} />
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

/** 公開している予算を保存するときの、確かめる項目と保存のボタン。 */
function PublishedSaveControls() {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const allChecked = CHECKLIST_OPTIONS.every((option) =>
    checked.has(option.value)
  );
  return (
    <div className="space-y-3 rounded border border-line-strong p-3">
      <ChecklistFieldset
        idPrefix="budget-save-checklist"
        legend="公開ページに出す前に確かめる項目"
        description="この予算は公開しています。保存すると、公開ページの数字がすぐに変わります。数字を県の資料と1つずつ照らし合わせてからチェックしてください。チェックは保存しません。"
        options={CHECKLIST_OPTIONS}
        name={`${CHECKLIST_FIELD}[]`}
        checked={checked}
        onChange={setChecked}
      />
      <FieldError name={CHECKLIST_FIELD} />
      <SubmitButton variant="primary" disabled={!allChecked}>
        <Save aria-hidden="true" className="size-4" />
        保存して公開ページを更新する
      </SubmitButton>
    </div>
  );
}

export function BudgetEditForm({ data }: { data: AdminBudgetEditData }) {
  const { budget, form, sessions, bills } = data;
  const published = budget.publishStatus === "published";
  return (
    <ActionForm
      action="/admin/budgets/[id]?save"
      params={{ id: String(budget.id) }}
      label="当初予算の編集"
      fields={FORM_FIELDS}
      className="space-y-8"
    >
      <fieldset className="space-y-4">
        <legend className="text-lg font-bold">年度と時点</legend>
        {published ? (
          <p className="text-sm">
            年度: {budget.fiscalYearLabel}（{budget.fiscalYear}
            年度。公開しているので変えられません。公開ページの URL
            に使っています）
          </p>
        ) : (
          <TextField
            id="budget-fiscal-year"
            name="fiscalYear"
            label="年度（西暦）"
            defaultValue={form.fiscalYear}
            inputMode="numeric"
            required
            hint="例: 2026（令和8年度）。公開ページの URL（/budgets/2026）になります。公開したあとは変えられません。"
          />
        )}
        <SelectField
          id="budget-stage"
          name="stage"
          label="いつの時点の数字か"
          defaultValue={form.stage}
          options={BUDGET_STAGES.map((stage) => ({
            value: stage,
            label: BUDGET_STAGE_LABELS[stage],
          }))}
          hint="県議会の議決の前は「案」にします。議決されたら「議決された当初予算」に変え、日付も議決の日にします（審議で数字が変わったら、数字も直します）。"
        />
        <TextField
          id="budget-as-of"
          name="asOfDate"
          type="date"
          label="時点の日付"
          defaultValue={form.asOfDate}
          hint={`${BUDGET_AS_OF_HINT.proposed}。${BUDGET_AS_OF_HINT.enacted}。`}
        />
        <SelectField
          id="budget-session"
          name="sessionId"
          label="審議する会期"
          defaultValue={form.sessionId}
          emptyLabel="（結びつけない）"
          options={sessions.map((session) => ({
            value: session.id,
            label: session.name,
          }))}
          hint="当初予算案を審議する定例会（ふつうは2月定例会）。会期のページに当初予算の欄が出て、予算のページから発言通告と請願・陳情へ案内します。"
        />
        <TextField
          id="budget-note"
          name="note"
          label="補足（任意）"
          defaultValue={form.note}
          multiline
          rows={2}
          maxLength={BUDGET_TEXT_LIMITS.note}
          hint={`${BUDGET_TEXT_LIMITS.note}文字まで。公開ページの総額の下に出ます（例: 知事選挙の年のため、骨格予算です）。評価や意見は書きません。`}
        />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-lg font-bold">一般会計の総額</legend>
        <p className="text-sm text-ink-muted">
          金額は、千円の単位で入れます（県の資料の表と同じ単位。カンマは付けても付けなくても構いません）。
        </p>
        <TextField
          id="budget-total"
          name="totalThousandYen"
          label="総額（千円）"
          defaultValue={form.totalThousandYen}
          inputMode="numeric"
        />
        <TextField
          id="budget-previous-total"
          name="previousTotalThousandYen"
          label="前の年度の当初予算の総額（千円。任意）"
          defaultValue={form.previousTotalThousandYen}
          inputMode="numeric"
          hint="入れると、前の年度からの増減を出します。"
        />
      </fieldset>

      <LineRows
        field="expenditures"
        title="歳出（分野ごと。目的別の款）"
        rows={form.expenditures}
      />
      <LineRows field="revenues" title="歳入（任意）" rows={form.revenues} />
      <ProjectRows rows={form.projects} />
      <SourceRows rows={form.sources} />
      <BillChoices bills={bills} />

      {published ? (
        <PublishedSaveControls />
      ) : (
        <SubmitButton variant="primary">
          <Save aria-hidden="true" className="size-4" />
          保存する（下書き）
        </SubmitButton>
      )}
    </ActionForm>
  );
}
