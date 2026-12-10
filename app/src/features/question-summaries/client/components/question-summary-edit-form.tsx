import { Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  ActionForm,
  buttonClassName,
  FieldError,
  SubmitButton,
  useActionFormState,
} from "#src/features/admin/client/components/action-form.tsx";
import { SelectField } from "#src/features/admin/client/components/fields.tsx";
import {
  MAX_QUESTION_SUMMARY_ANSWER_LENGTH,
  MAX_QUESTION_SUMMARY_ANSWERS,
  MAX_QUESTION_SUMMARY_HEADING_LENGTH,
  MAX_QUESTION_SUMMARY_ITEMS,
  MAX_QUESTION_SUMMARY_QUESTION_LENGTH,
  MAX_QUESTION_SUMMARY_RESPONDER_LENGTH,
  type MinutesSource,
  QUESTION_SUMMARY_ORIGINS,
  type QuestionSummaryItem,
  type QuestionSummaryOrigin,
} from "../../shared/types/question-summary-values.ts";
import { QUESTION_SUMMARY_ORIGIN_LABELS } from "../../shared/utils/question-summary-views.ts";
import { FormCell, INPUT_CLASS } from "./form-cell.tsx";
import { MinutesSourceFields } from "./minutes-source-fields.tsx";

export type QuestionSummaryEditValues = {
  items: QuestionSummaryItem[];
  source: MinutesSource | null;
  origin: QuestionSummaryOrigin;
};

type AnswerRow = { key: number; responder: string; answer: string };
type ItemRow = {
  key: number;
  heading: string;
  noticeTopic: string;
  question: string;
  answers: AnswerRow[];
};

let rowKey = 0;
function nextKey(): number {
  rowKey += 1;
  return rowKey;
}

function emptyAnswer(): AnswerRow {
  return { key: nextKey(), responder: "", answer: "" };
}

function emptyItem(): ItemRow {
  return {
    key: nextKey(),
    heading: "",
    noticeTopic: "",
    question: "",
    answers: [emptyAnswer()],
  };
}

function toRows(items: QuestionSummaryItem[]): ItemRow[] {
  return items.map((item) => ({
    key: nextKey(),
    heading: item.heading,
    noticeTopic: item.noticeTopic ?? "",
    question: item.question,
    answers: [
      ...item.answers.map((answer) => ({ key: nextKey(), ...answer })),
      // JavaScript が動かなくても答えを1つ足せるように、空の欄を1つ置いておく。
      ...(item.answers.length < MAX_QUESTION_SUMMARY_ANSWERS
        ? [emptyAnswer()]
        : []),
    ],
  }));
}

function AnswerFields({
  itemIndex,
  index,
  row,
  removable,
  onRemove,
}: {
  itemIndex: number;
  index: number;
  row: AnswerRow;
  removable: boolean;
  onRemove: () => void;
}) {
  const { ready } = useActionFormState();
  const prefix = `items[${itemIndex}][answers][${index}]`;
  const errorKey = (field: string) =>
    `items.${itemIndex}.answers.${index}.${field}`;
  const rowLabel = `項目${itemIndex + 1}の答え${index + 1}`;
  return (
    <li className="grid gap-2 rounded border border-line p-2 sm:grid-cols-[12rem_1fr_auto]">
      <FormCell name={errorKey("responder")} label="答えた人（役職）">
        {(a11y) => (
          <input
            type="text"
            name={`${prefix}[responder]`}
            defaultValue={row.responder}
            maxLength={MAX_QUESTION_SUMMARY_RESPONDER_LENGTH}
            aria-label={`${rowLabel}の答えた人（役職）`}
            placeholder="知事、健康福祉部長 など"
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </FormCell>
      <FormCell name={errorKey("answer")} label="どう答えたか">
        {(a11y) => (
          <textarea
            name={`${prefix}[answer]`}
            defaultValue={row.answer}
            rows={3}
            maxLength={MAX_QUESTION_SUMMARY_ANSWER_LENGTH}
            aria-label={`${rowLabel}のどう答えたか`}
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </FormCell>
      {removable && (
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
      )}
    </li>
  );
}

function ItemFields({
  index,
  row,
  topicOptions,
  onChange,
  onRemove,
}: {
  index: number;
  row: ItemRow;
  topicOptions: string[];
  onChange: (row: ItemRow) => void;
  onRemove: () => void;
}) {
  const { ready } = useActionFormState();
  const prefix = `items[${index}]`;
  const errorKey = (field: string) => `items.${index}.${field}`;
  const rowLabel = `項目${index + 1}`;
  // いまの通告にない見出しが入っていたら（通告が直されたときなど）、選べるように残す。
  const options =
    row.noticeTopic !== "" && !topicOptions.includes(row.noticeTopic)
      ? [...topicOptions, row.noticeTopic]
      : topicOptions;
  return (
    <li className="space-y-3 rounded border border-line p-3">
      <p className="text-sm font-bold">{rowLabel}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <FormCell name={errorKey("heading")} label="見出し（20字ほど）">
          {(a11y) => (
            <input
              type="text"
              name={`${prefix}[heading]`}
              defaultValue={row.heading}
              maxLength={MAX_QUESTION_SUMMARY_HEADING_LENGTH}
              aria-label={`${rowLabel}の見出し`}
              className={INPUT_CLASS}
              {...a11y}
            />
          )}
        </FormCell>
        <FormCell name={errorKey("noticeTopic")} label="発言通告の項目">
          {(a11y) => (
            <select
              name={`${prefix}[noticeTopic]`}
              defaultValue={row.noticeTopic}
              aria-label={`${rowLabel}の発言通告の項目`}
              className={INPUT_CLASS}
              {...a11y}
            >
              <option value="">結びつけない</option>
              {options.map((topic) => (
                <option key={topic} value={topic}>
                  {topicOptions.includes(topic)
                    ? topic
                    : `${topic}（いまの通告にない）`}
                </option>
              ))}
            </select>
          )}
        </FormCell>
      </div>
      <FormCell name={errorKey("question")} label="何を聞いたか">
        {(a11y) => (
          <textarea
            name={`${prefix}[question]`}
            defaultValue={row.question}
            rows={3}
            maxLength={MAX_QUESTION_SUMMARY_QUESTION_LENGTH}
            aria-label={`${rowLabel}の何を聞いたか`}
            className={INPUT_CLASS}
            {...a11y}
          />
        )}
      </FormCell>
      <div className="space-y-2">
        <p className="text-xs font-bold text-ink-muted">
          答え（答えた順。{MAX_QUESTION_SUMMARY_ANSWERS}件まで）
        </p>
        <FieldError name={errorKey("answers")} />
        <ol className="space-y-2">
          {row.answers.map((answer, answerIndex) => (
            <AnswerFields
              key={answer.key}
              itemIndex={index}
              index={answerIndex}
              row={answer}
              removable={row.answers.length > 1}
              onRemove={() =>
                onChange({
                  ...row,
                  answers: row.answers.filter(
                    (item) => item.key !== answer.key
                  ),
                })
              }
            />
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onChange({ ...row, answers: [...row.answers, emptyAnswer()] })
            }
            disabled={
              !ready || row.answers.length >= MAX_QUESTION_SUMMARY_ANSWERS
            }
            className={buttonClassName("secondary")}
          >
            <Plus aria-hidden="true" className="size-4" />
            <span className="sr-only">{rowLabel}に</span>答えを足す
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={!ready}
            className={buttonClassName("secondary")}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {rowLabel}を消す
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * 要約の書きかけの版の編集（会議録の出典・どう作ったか・項目）。保存しても、公開ページは
 * 変わらない（公開ページに出すのは、公開の操作をしたとき）。
 */
export function QuestionSummaryEditForm({
  summaryId,
  values,
  topicOptions,
  published,
}: {
  summaryId: number;
  values: QuestionSummaryEditValues;
  /** いま公開している発言通告の、この議員の項目の見出し。 */
  topicOptions: string[];
  published: boolean;
}) {
  const [rows, setRows] = useState<ItemRow[]>(() => [
    ...toRows(values.items),
    // JavaScript が動かなくても1項目は足せるように、空の項目を1つ置いておく。
    emptyItem(),
  ]);
  return (
    <ActionForm
      action="/admin/question-summaries/[id]?save"
      params={{ id: String(summaryId) }}
      label="要約の編集"
      fields={["source", "origin", "items"]}
      className="space-y-4"
    >
      <MinutesSourceFields idPrefix="summary-source" values={values.source} />
      <SelectField
        id="summary-origin"
        name="origin"
        label="どう作ったか"
        defaultValue={values.origin}
        options={QUESTION_SUMMARY_ORIGINS.map((origin) => ({
          value: origin,
          label: QUESTION_SUMMARY_ORIGIN_LABELS[origin],
        }))}
        hint="公開ページの要約の終わりに、AI が下書きしたかどうかを出します。"
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold">項目</legend>
        <p className="text-sm text-ink-muted">
          議員が尋ねたことのまとまりごとに1項目です。「何を聞いたか」は「〜を尋ねた」「〜を求めた」と、議員の発言として書きます。答えは、答えた人を役職で書き（職員の名前は書かない）、言ったことを短く言い換えます。会議録の文を写さず、評価する言葉を足しません。見出し・何を聞いたか・答えがすべて空の項目は保存しません。
        </p>
        <FieldError name="items" />
        <ol className="space-y-3">
          {rows.map((row, index) => (
            <ItemFields
              key={row.key}
              index={index}
              row={row}
              topicOptions={topicOptions}
              onChange={(next) =>
                setRows((current) =>
                  current.map((item) => (item.key === row.key ? next : item))
                )
              }
              onRemove={() =>
                setRows((current) =>
                  current.filter((item) => item.key !== row.key)
                )
              }
            />
          ))}
        </ol>
        <AddItemButton
          disabled={rows.length >= MAX_QUESTION_SUMMARY_ITEMS + 1}
          onAdd={() => setRows((current) => [...current, emptyItem()])}
        />
      </fieldset>
      <SubmitButton variant="primary">
        <Save aria-hidden="true" className="size-4" />
        {published ? "保存する（公開ページはまだ変わりません）" : "保存する"}
      </SubmitButton>
    </ActionForm>
  );
}

function AddItemButton({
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
      項目を足す
    </button>
  );
}
