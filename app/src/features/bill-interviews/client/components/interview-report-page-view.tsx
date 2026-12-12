import { Link } from "@void/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import {
  billHref,
  sessionHref,
} from "#src/features/bills/shared/utils/public-paths.ts";
import type { InterviewReportPageData } from "../../server/services/public-interview-pages.ts";
import { INTERVIEW_REPORT_FEW_RESPONSES } from "../../shared/types/interview-report-values.ts";
import { interviewHref } from "../../shared/utils/interview-paths.ts";
import { INTERVIEW_REPORT_PREVALENCE_LABELS } from "../../shared/utils/interview-report-views.ts";
import { InterviewReportStats } from "./interview-report-stats.tsx";

function japaneseDateOf(timestamp: string): string | null {
  const date = isoTimestampToJapanDate(timestamp);
  return date === null ? null : formatJapaneseDate(date);
}

/**
 * AI インタビューのレポートのページ（#89）。公開した版と、回答の記録から数えた件数だけを出す。
 * 1人ずつの回答は出さない。「このレポートについて」の文は決まった文で、いつも出す。
 */
export function InterviewReportPageView({
  session,
  bill,
  content,
  stats,
  period,
  stanceRows,
  fewResponses,
  firstPublishedAt,
  publishedAt,
  interviewOpen,
}: InterviewReportPageData) {
  const billPath = billHref(session.slug, bill.slug);
  const firstPublishedOn = japaneseDateOf(firstPublishedAt);
  const publishedOn = japaneseDateOf(publishedAt);
  return (
    <article className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: bill.numberLabel, href: billPath },
            { label: "AI インタビューのレポート" },
          ]}
        />
        <div className="space-y-3 rounded-3xl bg-surface p-5 sm:p-7">
          <p className="flex flex-wrap gap-x-2 text-sm text-ink-muted">
            <span>{session.name}</span>
            <span className="font-bold text-ink">{bill.numberLabel}</span>
          </p>
          <h1 className="text-2xl leading-snug font-bold sm:text-title">
            AI インタビューのレポート：{bill.title}
          </h1>
          <p className="leading-relaxed">
            この議案についての AI
            インタビューに寄せられた声を、論点ごとにまとめました。
          </p>
          <p className="text-sm text-ink-muted">
            {firstPublishedOn && `公開日: ${firstPublishedOn}`}
            {publishedOn &&
              publishedOn !== firstPublishedOn &&
              `・更新日: ${publishedOn}`}
          </p>
        </div>
      </div>

      <section aria-labelledby="report-about" className="space-y-3">
        <h2 id="report-about" className="text-xl font-bold">
          このレポートについて
        </h2>
        <div className="space-y-2 rounded-2xl bg-brand-soft-gradient p-5 leading-relaxed sm:p-6">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              答えたいと思った人が答えた声をまとめたものです。統計的な調査（世論調査）ではなく、長野県に住む人全体の考えを表すものではありません。
            </li>
            <li>
              AI
              が回答をまとめ、このサイトの運営者が回答と見比べて確かめ、直してから公開しました。
            </li>
            <li>
              1人ずつの回答は公開しません。回答の文をそのまま載せず、言い換えてまとめています。
            </li>
            <li>
              件数・期間・立場ごとの件数は、まとめに使った回答の記録から数えたものです。
            </li>
            <li>
              このレポートは、議員・会派・政党・県民など、だれでも参考にできます。議員や政党が、政治活動の参考にすることも含みます。
            </li>
          </ul>
          {fewResponses && (
            <p className="font-bold">
              もとにした回答が{INTERVIEW_REPORT_FEW_RESPONSES}
              件より少ないため、どの声が多い・少ないという見方は、とくに当てになりません。
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="report-stats" className="space-y-3">
        <h2 id="report-stats" className="text-xl font-bold">
          回答の数
        </h2>
        <div className="rounded-2xl bg-surface p-5 sm:p-6">
          <InterviewReportStats
            responseCount={stats.responseCount}
            period={period}
            stanceRows={stanceRows}
          />
        </div>
      </section>

      <section aria-labelledby="report-overview" className="space-y-3">
        <h2 id="report-overview" className="text-xl font-bold">
          全体のまとめ
        </h2>
        <p className="whitespace-pre-wrap rounded-2xl bg-surface p-5 leading-relaxed sm:p-6">
          {content.overview}
        </p>
      </section>

      <section aria-labelledby="report-themes" className="space-y-3">
        <h2 id="report-themes" className="text-xl font-bold">
          主な声
        </h2>
        <p className="text-sm text-ink-muted">
          「多くの回答」「いくつかの回答」「少数の回答」は、まとめに使った回答の中でのおおよその多さです。少数の声も載せています。
        </p>
        <ol className="space-y-3">
          {content.themes.map((theme, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びは公開した順で、変わらない
              key={index}
              className="space-y-2 rounded-2xl bg-surface p-5 sm:p-6"
            >
              <h3 className="text-lg leading-snug font-bold">{theme.title}</h3>
              <p className="inline-block rounded-md bg-surface-muted px-2 py-0.5 text-sm">
                {INTERVIEW_REPORT_PREVALENCE_LABELS[theme.prevalence]}
              </p>
              <p className="whitespace-pre-wrap leading-relaxed">
                {theme.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {content.divergences.length > 0 && (
        <section aria-labelledby="report-divergences" className="space-y-3">
          <h2 id="report-divergences" className="text-xl font-bold">
            意見が分かれた点
          </h2>
          <ul className="list-disc space-y-2 rounded-2xl bg-surface p-5 pl-10 leading-relaxed sm:p-6 sm:pl-11">
            {content.divergences.map((text, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びは公開した順で、変わらない
              <li key={index}>{text}</li>
            ))}
          </ul>
        </section>
      )}

      {content.notes.length > 0 && (
        <section aria-labelledby="report-notes" className="space-y-3">
          <h2 id="report-notes" className="text-xl font-bold">
            読むときの注意
          </h2>
          <ul className="list-disc space-y-2 rounded-2xl bg-surface p-5 pl-10 leading-relaxed sm:p-6 sm:pl-11">
            {content.notes.map((text, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 並びは公開した順で、変わらない
              <li key={index}>{text}</li>
            ))}
          </ul>
        </section>
      )}

      {interviewOpen && (
        <section
          aria-labelledby="report-interview-open"
          className="space-y-3 rounded-2xl bg-surface p-5 sm:p-6"
        >
          <h2 id="report-interview-open" className="text-xl font-bold">
            インタビューは受け付けています
          </h2>
          <p className="leading-relaxed">
            このレポートを作ったあとに届いた回答は、入っていません。あなたの声も聞かせてください。
          </p>
          <p>
            <Link
              href={interviewHref(session.slug, bill.slug)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-gradient px-5 py-2 font-bold text-primary-ink"
            >
              インタビューに答える
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        </section>
      )}

      <p>
        <Link
          href={billPath}
          className="inline-flex min-h-11 items-center gap-1 font-bold text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          議案のページにもどる
        </Link>
      </p>
    </article>
  );
}
