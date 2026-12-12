import { CircleAlert, Save } from "lucide-react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
  useFieldA11y,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import {
  INTERVIEW_REPORT_PREVALENCES,
  type InterviewReportContent,
  type InterviewReportTheme,
  MAX_INTERVIEW_REPORT_LIST_ITEMS,
  MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH,
  MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH,
  MAX_INTERVIEW_REPORT_THEMES,
} from "../../shared/types/interview-report-values.ts";
import type { InterviewReportWarnings } from "../../shared/utils/interview-report-output.ts";
import { INTERVIEW_REPORT_PREVALENCE_LABELS } from "../../shared/utils/interview-report-views.ts";

const INPUT_CLASS =
  "min-h-11 w-full rounded border border-line-strong bg-surface px-3 py-2 aria-[invalid=true]:border-danger";
const FLAGGED_CLASS = "border-caution-line bg-caution-surface";

/** 空の行を何行足して出すか（画面の JavaScript がなくても、主な声を足せるように）。 */
const BLANK_THEME_ROWS = 2;

/** 欄に付いた印（写しの疑い・連絡先らしい文字）の文。なければ null。 */
function flagText(
  label: string,
  warnings: InterviewReportWarnings
): string | null {
  const copied = warnings.copied.find((item) => item.label === label);
  const texts = [
    copied &&
      `回答と同じ文字の並びが${copied.longestRun}文字続いています（写しの疑い）。言い換えてください。`,
    warnings.contacts.includes(label) &&
      "URL・メールアドレス・電話番号らしい文字があります。",
    warnings.counts.includes(label) &&
      "件数・人数らしい文字があります。回答の数と食い違っていないか確かめてください。",
  ].filter((text): text is string => Boolean(text));
  return texts.length > 0 ? texts.join("") : null;
}

function FlagNote({ text }: { text: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <p className="flex gap-1 text-sm font-bold text-caution">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}

function ThemeRow({
  index,
  theme,
  warnings,
}: {
  index: number;
  theme: InterviewReportTheme | null;
  warnings: InterviewReportWarnings;
}) {
  const number = index + 1;
  const prefix = `themes[${index}]`;
  const titleA11y = useFieldA11y(`themes.${index}.title`);
  const prevalenceA11y = useFieldA11y(`themes.${index}.prevalence`);
  const bodyA11y = useFieldA11y(`themes.${index}.body`);
  const titleFlag = flagText(`主な声${number}の見出し`, warnings);
  const bodyFlag = flagText(`主な声${number}の中身`, warnings);
  return (
    <li className="space-y-2 rounded border border-line p-3">
      <p className="text-sm font-bold">
        主な声{number}
        {theme === null && (
          <span className="ml-2 font-normal text-ink-muted">（空き）</span>
        )}
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem]">
        <div className="space-y-1">
          <label
            htmlFor={`report-theme-${index}-title`}
            className="block text-xs text-ink-muted"
          >
            見出し
          </label>
          <input
            id={`report-theme-${index}-title`}
            type="text"
            name={`${prefix}[title]`}
            defaultValue={theme?.title ?? ""}
            maxLength={MAX_INTERVIEW_REPORT_THEME_TITLE_LENGTH}
            className={`${INPUT_CLASS} ${titleFlag ? FLAGGED_CLASS : ""}`}
            {...titleA11y}
          />
          <FieldError name={`themes.${index}.title`} />
          <FlagNote text={titleFlag} />
        </div>
        <div className="space-y-1">
          <label
            htmlFor={`report-theme-${index}-prevalence`}
            className="block text-xs text-ink-muted"
          >
            おおよその多さ
          </label>
          <select
            id={`report-theme-${index}-prevalence`}
            name={`${prefix}[prevalence]`}
            defaultValue={theme?.prevalence ?? ""}
            className={INPUT_CLASS}
            {...prevalenceA11y}
          >
            <option value="">選ぶ</option>
            {INTERVIEW_REPORT_PREVALENCES.map((value) => (
              <option key={value} value={value}>
                {INTERVIEW_REPORT_PREVALENCE_LABELS[value]}
              </option>
            ))}
          </select>
          <FieldError name={`themes.${index}.prevalence`} />
        </div>
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`report-theme-${index}-body`}
          className="block text-xs text-ink-muted"
        >
          どんな声があったか
        </label>
        <textarea
          id={`report-theme-${index}-body`}
          name={`${prefix}[body]`}
          defaultValue={theme?.body ?? ""}
          rows={4}
          maxLength={MAX_INTERVIEW_REPORT_THEME_BODY_LENGTH}
          className={`${INPUT_CLASS} ${bodyFlag ? FLAGGED_CLASS : ""}`}
          {...bodyA11y}
        />
        <FieldError name={`themes.${index}.body`} />
        <FlagNote text={bodyFlag} />
      </div>
    </li>
  );
}

/** 1行に1つの欄（分かれた点・読むときの注意）の、行ごとの印。 */
function listFlags(
  name: string,
  count: number,
  warnings: InterviewReportWarnings
): string[] {
  return Array.from({ length: count }, (_, index) => {
    const text = flagText(`${name}${index + 1}`, warnings);
    return text ? `${index + 1}行目: ${text}` : null;
  }).filter((text): text is string => text !== null);
}

/**
 * レポートの書きかけの版を直して保存するフォーム。保存しても、公開ページは変わらない。
 * 写しの疑い・連絡先らしい文字のある欄には、印と文を出す（保存すると確かめ直す）。
 */
export function InterviewReportEditForm({
  interviewId,
  revision,
  content,
  warnings,
}: {
  interviewId: number;
  revision: number;
  content: InterviewReportContent;
  warnings: InterviewReportWarnings;
}) {
  const themeRows: (InterviewReportTheme | null)[] = [
    ...content.themes,
    ...Array.from(
      {
        length: Math.max(
          0,
          Math.min(
            BLANK_THEME_ROWS,
            MAX_INTERVIEW_REPORT_THEMES - content.themes.length
          )
        ),
      },
      () => null
    ),
  ];
  const overviewFlag = flagText("全体のまとめ", warnings);
  const divergenceFlags = listFlags(
    "分かれた点",
    content.divergences.length,
    warnings
  );
  const noteFlags = listFlags("読むときの注意", content.notes.length, warnings);
  return (
    <ActionForm
      action="/admin/interviews/[id]/report?save"
      params={{ id: String(interviewId) }}
      label="レポートの保存"
      fields={["checkedRevision", "overview", "themes", "divergences", "notes"]}
      className="space-y-5"
    >
      <input type="hidden" name="checkedRevision" value={String(revision)} />
      <div className="space-y-1">
        <TextField
          id="report-overview"
          name="overview"
          label="全体のまとめ"
          defaultValue={content.overview}
          multiline
          rows={6}
          maxLength={MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH}
          hint={`${MAX_INTERVIEW_REPORT_OVERVIEW_LENGTH}文字まで。回答の文をそのまま写さず、言い換えて書きます。`}
        />
        <FlagNote text={overviewFlag} />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">主な声（論点ごと）</legend>
        <p className="text-sm text-ink-muted">
          多い順に並べます。{MAX_INTERVIEW_REPORT_THEMES}
          つまで。消すときは、見出しと中身を空にして保存します。
        </p>
        <FieldError name="themes" />
        <ol className="space-y-3">
          {themeRows.map((theme, index) => (
            <ThemeRow
              // 行は並べ替えないので、番号を鍵にする。
              // biome-ignore lint/suspicious/noArrayIndexKey: 行の位置がそのまま欄の名前になる
              key={index}
              index={index}
              theme={theme}
              warnings={warnings}
            />
          ))}
        </ol>
      </fieldset>

      <div className="space-y-1">
        <TextField
          id="report-divergences"
          name="divergences"
          label="意見が分かれた点"
          defaultValue={content.divergences.join("\n")}
          multiline
          rows={4}
          hint={`1行に1つ、${MAX_INTERVIEW_REPORT_LIST_ITEMS}つまで。分かれていなければ空にします。`}
        />
        {divergenceFlags.map((text) => (
          <FlagNote key={text} text={text} />
        ))}
      </div>

      <div className="space-y-1">
        <TextField
          id="report-notes"
          name="notes"
          label="読むときの注意"
          defaultValue={content.notes.join("\n")}
          multiline
          rows={4}
          hint={`1行に1つ、${MAX_INTERVIEW_REPORT_LIST_ITEMS}つまで。回答の数・統計的な調査ではないこと・作り方は、公開ページにいつも出すので、ここに書かなくてよいです。`}
        />
        {noteFlags.map((text) => (
          <FlagNote key={text} text={text} />
        ))}
      </div>

      <SubmitButton>
        <Save aria-hidden="true" className="size-4" />
        レポートを保存する（公開ページは変わりません）
      </SubmitButton>
    </ActionForm>
  );
}
