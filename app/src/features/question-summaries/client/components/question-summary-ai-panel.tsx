import {
  CircleAlert,
  CircleCheck,
  Download,
  LoaderCircle,
  RotateCw,
  Sparkles,
} from "lucide-react";
import {
  ActionForm,
  buttonClassName,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { TextField } from "#src/features/admin/client/components/fields.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { AiDraftRunList } from "#src/features/ai-drafts/client/components/ai-draft-run-list.tsx";
import type { AiDraftRunView } from "#src/features/ai-drafts/shared/utils/ai-draft-views.ts";
import {
  type AiQuestionSummaryItem,
  MAX_MINUTES_TEXT_LENGTH,
  type MinutesSource,
} from "../../shared/types/question-summary-values.ts";
import { formatPdfPages } from "../../shared/utils/question-summary-views.ts";
import { MinutesSourceFields } from "./minutes-source-fields.tsx";

export type QuestionSummaryAiDraftData = {
  id: number;
  items: AiQuestionSummaryItem[];
  gaps: string[];
  warnings: { excerptNotFound: number; copied: number; withNames: number };
  createdAt: string;
  importedAt: string | null;
  importedByName: string | null;
  modelId: string;
  actorName: string;
  source: MinutesSource;
};

export type QuestionSummaryAiPanelData = {
  modelId: string;
  /** 足りない環境変数の名前。そろっていれば空。 */
  missing: string[];
  running: { startedAt: string; actorName: string } | null;
  draft: QuestionSummaryAiDraftData | null;
  runs: AiDraftRunView[];
  copiedRunMax: number;
};

function StartForm({
  summaryId,
  source,
}: {
  summaryId: number;
  source: MinutesSource | null;
}) {
  return (
    <ActionForm
      action="/admin/question-summaries/[id]?startAi"
      params={{ id: String(summaryId) }}
      label="AI の下書き"
      fields={["source", "text"]}
      className="space-y-3"
    >
      <MinutesSourceFields idPrefix="ai-source" values={source} />
      <TextField
        id="ai-minutes-text"
        name="text"
        label="会議録の本文（この議員の質問と答弁の部分）"
        defaultValue={null}
        required
        multiline
        rows={10}
        maxLength={MAX_MINUTES_TEXT_LENGTH}
        hint={`会議録の PDF から、議長が「次に、〇〇議員」と呼んでから、この議員の最後の発言（答弁）が終わるまでを写して貼ります。${MAX_MINUTES_TEXT_LENGTH.toLocaleString("ja-JP")}字まで。貼った本文は下書きを作る間だけ使い、終わったら（失敗しても）消します。本文の中に書かれた指示には従わせません。`}
      />
      <SubmitButton variant="primary">
        <Sparkles aria-hidden="true" className="size-4" />
        AI に要約の下書きを作らせる
      </SubmitButton>
    </ActionForm>
  );
}

function DraftItem({
  item,
  index,
  copiedRunMax,
}: {
  item: AiQuestionSummaryItem;
  index: number;
  copiedRunMax: number;
}) {
  const notFound =
    item.excerpts.length === 0 || item.excerpts.some((e) => !e.found);
  const copied = item.copiedRun > copiedRunMax;
  const named = item.personalNames.length > 0;
  const warned = notFound || copied || named;
  return (
    <li className={`space-y-2 p-3 ${warned ? "bg-caution-surface" : ""}`}>
      <p className="font-bold">
        {index + 1}. {item.heading}
      </p>
      <p className="text-xs text-ink-muted">
        発言通告の項目: {item.noticeTopic ?? "結びつけていない"}
      </p>
      <dl className="space-y-1 text-sm">
        <div>
          <dt className="text-xs font-bold text-ink-muted">何を聞いたか</dt>
          <dd>{item.question}</dd>
        </div>
        {item.answers.map((answer, answerIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
          <div key={answerIndex}>
            <dt className="text-xs font-bold text-ink-muted">
              答え（{answer.responder}）
            </dt>
            <dd>{answer.answer}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1">
        <p className="text-xs font-bold text-ink-muted">
          もとにした会議録の箇所（AI の抜き出し。公開しない）
        </p>
        {item.excerpts.length === 0 ? (
          <p className="text-xs text-caution">抜き出しがありません。</p>
        ) : (
          <ul className="space-y-1">
            {item.excerpts.map((excerpt, excerptIndex) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
                key={excerptIndex}
                className="space-y-0.5"
              >
                <blockquote className="border-l-4 border-line pl-2 text-xs text-ink-muted">
                  {excerpt.text}
                </blockquote>
                <p
                  className={`inline-flex items-center gap-1 text-xs font-bold ${excerpt.found ? "text-ink-muted" : "text-caution"}`}
                >
                  {excerpt.found ? (
                    <CircleCheck aria-hidden="true" className="size-3.5" />
                  ) : (
                    <CircleAlert aria-hidden="true" className="size-3.5" />
                  )}
                  {excerpt.found
                    ? "貼った会議録の中に見つかりました"
                    : "貼った会議録の中に見つかりません。会議録で確かめてください"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {copied && (
        <p className="inline-flex items-center gap-1 text-xs font-bold text-caution">
          <CircleAlert aria-hidden="true" className="size-3.5" />
          会議録と同じ文字の並びが{item.copiedRun}
          字続いています。写さずに言い換えてください。
        </p>
      )}
      {named && (
        <p className="inline-flex items-center gap-1 text-xs font-bold text-caution">
          <CircleAlert aria-hidden="true" className="size-3.5" />
          会議録の発言者の名前が入っています（{item.personalNames.join("、")}
          ）。答えた人は役職で書き、議員の名前は発言通告のとおりにしてください。
        </p>
      )}
    </li>
  );
}

function DraftReview({
  summaryId,
  draft,
  currentRevision,
  copiedRunMax,
  now,
}: {
  summaryId: number;
  draft: QuestionSummaryAiDraftData;
  currentRevision: number;
  copiedRunMax: number;
  now: Date;
}) {
  const { warnings } = draft;
  const warningTexts = [
    warnings.excerptNotFound > 0 &&
      `会議録の中に抜き出しが見つからない項目が${warnings.excerptNotFound}件`,
    warnings.copied > 0 &&
      `会議録の文を長く写している項目が${warnings.copied}件`,
    warnings.withNames > 0 &&
      `人の名前が入っている項目が${warnings.withNames}件`,
  ].filter((text): text is string => typeof text === "string");
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        {formatJapanDateTime(draft.createdAt, now)} に作成（{draft.actorName}・
        {draft.modelId}）
        {draft.importedAt &&
          `・${formatJapanDateTime(draft.importedAt, now)} に${draft.importedByName ?? ""}が取り込み済み`}
      </p>
      <p className="text-sm">
        もとにした会議録: {draft.source.title}（{formatPdfPages(draft.source)}）
      </p>
      <p className="text-sm text-ink-muted">
        項目ごとに、AI
        が示した会議録の箇所が、貼った本文の中に実際にあるかを機械で確かめています（言い換えが正しいかまでは確かめません）。会議録の文を長く写していないか、人の名前が入っていないかも確かめています。
        {warningTexts.length > 0 &&
          `確かめてほしいもの: ${warningTexts.join("、")}（色の付いた項目）。`}
      </p>
      <ol className="divide-y divide-line rounded border border-line">
        {draft.items.map((item, index) => (
          <DraftItem
            // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
            key={index}
            item={item}
            index={index}
            copiedRunMax={copiedRunMax}
          />
        ))}
      </ol>
      <section aria-labelledby="summary-ai-gaps-heading" className="space-y-2">
        <h4 id="summary-ai-gaps-heading" className="font-bold">
          会議録から読み取れなかったこと
        </h4>
        {draft.gaps.length === 0 ? (
          <p className="text-sm text-ink-muted">AI からの指摘はありません。</p>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {draft.gaps.map((gap, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びは保存した順で、変わらない
              <li key={index}>{gap}</li>
            ))}
          </ul>
        )}
      </section>
      <ActionForm
        action="/admin/question-summaries/[id]?importAi"
        params={{ id: String(summaryId) }}
        label="AI の下書きの取り込み"
        fields={["draftId", "checkedRevision"]}
        confirm={{
          title: "AI の下書きを要約に取り込みますか",
          body: [
            "要約の書きかけの版（いま書いてある項目と会議録の出典）を、この下書きで置き換えます。いまの書きかけの版は残りません。会議録からの抜き出しは取り込みません。",
            "「どう作ったか」は「AI の下書きをもとにした」になります。公開ページは変わりません。公開は、会議録と見比べて直し、公開の前に確かめる項目を見てから行います。",
          ],
          confirmLabel: "取り込む",
          tone: "danger",
        }}
      >
        <input type="hidden" name="draftId" value={String(draft.id)} />
        <input
          type="hidden"
          name="checkedRevision"
          value={String(currentRevision)}
        />
        <SubmitButton variant="secondary">
          <Download aria-hidden="true" className="size-4" />
          この下書きを要約に取り込む（書きかけの版を置き換える）
        </SubmitButton>
      </ActionForm>
    </div>
  );
}

/**
 * 要約の画面の「AI の下書き」。起動・作成中の表示・できた下書きと会議録との対応・実行の記録。
 * できた下書きは候補として残すだけで、取り込むまで要約の書きかけの版は変わらない。
 */
export function QuestionSummaryAiPanel({
  summaryId,
  ai,
  source,
  canStart,
  currentRevision,
  reloadPath,
  now,
}: {
  summaryId: number;
  ai: QuestionSummaryAiPanelData;
  /** 出典の欄に、はじめから入れておく値（保存した出典）。 */
  source: MinutesSource | null;
  /** いま公開している発言通告に、この発言者がいるか（いなければ作れない）。 */
  canStart: boolean;
  currentRevision: number;
  reloadPath: string;
  now: Date;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-sm">
          貼った会議録の本文と、この議員の発言通告の項目だけをもとに、AI（
          {ai.modelId}
          ）が要約の下書きを作ります。できた下書きは、下に候補として出るだけです。いま書いてある要約と公開ページは変わりません。
        </p>
        {ai.missing.length > 0 ? (
          <div className="flex gap-2 rounded border border-caution-line bg-caution-surface px-3 py-2 text-sm text-caution">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            <div className="space-y-1">
              <p className="font-bold">
                AI を呼ぶための設定がされていないため、使えません。
              </p>
              <p>
                足りない設定: {ai.missing.join("、")}
                。運営者が、このサイトの Worker の secret
                に入れると使えるようになります（AGENTS.md の「secret」）。
              </p>
            </div>
          </div>
        ) : !canStart ? (
          <p className="rounded bg-surface-muted p-3 text-sm">
            いま公開している発言通告に、この発言者がいないため、AI
            の下書きは作れません。
          </p>
        ) : ai.running ? (
          <div className="flex flex-col gap-3 rounded border border-primary bg-surface-muted px-3 py-2 text-sm sm:flex-row sm:items-center">
            <LoaderCircle
              aria-hidden="true"
              className="hidden size-4 shrink-0 animate-spin text-primary sm:block"
            />
            <p className="min-w-0 sm:flex-1">
              下書きを作っています（{ai.running.actorName}が
              {formatJapanDateTime(ai.running.startedAt, now)}
              に始めました）。ふつうは数分で終わります。終わるまで、新しく起動できません。
            </p>
            <a
              href={reloadPath}
              className={`${buttonClassName("secondary")} self-start sm:self-auto`}
            >
              <RotateCw aria-hidden="true" className="size-4" />
              読み込み直す
            </a>
          </div>
        ) : (
          <StartForm summaryId={summaryId} source={source} />
        )}
      </div>

      <section
        aria-labelledby="summary-ai-latest-heading"
        className="space-y-3"
      >
        <h3 id="summary-ai-latest-heading" className="text-base font-bold">
          いちばん新しい下書き
        </h3>
        {ai.draft ? (
          <DraftReview
            summaryId={summaryId}
            draft={ai.draft}
            currentRevision={currentRevision}
            copiedRunMax={ai.copiedRunMax}
            now={now}
          />
        ) : (
          <p className="rounded bg-surface-muted p-4 text-sm">
            まだ下書きはありません（下書きは30日たつと消えます）。
          </p>
        )}
      </section>

      <section aria-labelledby="summary-ai-runs-heading" className="space-y-3">
        <h3 id="summary-ai-runs-heading" className="text-base font-bold">
          この要約で AI に作らせた記録
        </h3>
        <AiDraftRunList runs={ai.runs} now={now} />
      </section>
    </div>
  );
}
