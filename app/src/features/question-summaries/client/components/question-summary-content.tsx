import { ExternalLink } from "lucide-react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { MINUTES_PUBLISHER } from "../../shared/types/question-summary-values.ts";
import type { PublicQuestionSummary } from "../../shared/utils/question-summary-views.ts";

/**
 * 公開している質問の要約（項目ごとの「何を聞いたか」「だれがどう答えたか」）と、会議録の出典。
 * 発言通告のページと議員のページで、発言者の通告の下に `<details>` で開けるように出す
 * （画面の JavaScript がなくても開ける）。
 */
export function QuestionSummaryDetails({
  summary,
  speakerName,
}: {
  summary: PublicQuestionSummary;
  speakerName: string;
}) {
  return (
    <details className="group rounded-xl border border-line bg-surface-muted px-4 py-2">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-primary">
        質問と答えの要約を読む
        <span className="sr-only">（{speakerName}）</span>
      </summary>
      <div className="mt-2">
        <QuestionSummaryContent summary={summary} />
      </div>
    </details>
  );
}

export function QuestionSummaryContent({
  summary,
}: {
  summary: PublicQuestionSummary;
}) {
  const { source } = summary;
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <ol className="space-y-4">
        {summary.items.map((item, index) => (
          // 並びは公開した順で、変わらない。
          // biome-ignore lint/suspicious/noArrayIndexKey: 見出しが重なることがあるので、順番を鍵にする
          <li key={index} className="space-y-2">
            <p className="font-bold">{item.heading}</p>
            {item.noticeTopic && (
              <p className="text-xs text-ink-muted">
                発言通告の項目: {item.noticeTopic}
              </p>
            )}
            <dl className="space-y-2">
              <div>
                <dt className="text-xs font-bold text-ink-muted">質問</dt>
                <dd>{item.question}</dd>
              </div>
              {item.answers.map((answer, answerIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 同じ役職が2度答えることがあるので、順番を鍵にする
                <div key={answerIndex}>
                  <dt className="text-xs font-bold text-ink-muted">
                    答え（{answer.responder}）
                  </dt>
                  <dd>{answer.answer}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
      <div className="space-y-1 border-t border-line pt-3 text-xs text-ink-muted">
        <p>
          この要約は、会議録をもとに、このサイトが短く書き直したものです（
          {summary.originLabel}
          ）。発言の正確な言葉は、会議録で確かめてください。
        </p>
        <p>
          出典: {MINUTES_PUBLISHER}「
          <a
            href={source.pdfHref}
            className="inline-flex items-center gap-0.5 text-primary underline underline-offset-4"
          >
            {source.title}
            <ExternalLink aria-hidden="true" className="size-3" />
          </a>
          」（{source.pagesLabel}。
          <a
            href={source.pageUrl}
            className="text-primary underline underline-offset-4"
          >
            会議録の一覧のページ
          </a>
          ）
        </p>
        <p>最終確認日: {formatJapaneseDate(source.checkedOn)}</p>
      </div>
    </div>
  );
}
