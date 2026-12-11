import { Link } from "@void/react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Breadcrumbs } from "#src/components/ui/breadcrumbs.tsx";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { formatMonthDayWithWeekday } from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { sessionHref } from "#src/features/bills/shared/utils/public-paths.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import { QuestionNoticeDayList } from "#src/features/question-notices/client/components/question-notice-day-list.tsx";
import { ASSEMBLY_LIVE_URL } from "#src/features/question-notices/shared/data/assembly-links.ts";
import { QuestionSummaryDetails } from "#src/features/question-summaries/client/components/question-summary-content.tsx";
import { questionNoticeDayHref } from "#src/features/question-notices/shared/utils/question-notice-hrefs.ts";
import { ISSUES_URL } from "#src/lib/site.ts";
import type { Props } from "./questions.server.ts";

export default function SessionQuestionsPage({
  session,
  days,
  speakerCount,
  summaryCount,
  source,
}: Props) {
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "トップ", href: "/" },
            { label: session.name, href: sessionHref(session.slug) },
            { label: "発言通告" },
          ]}
        />
        <div className="space-y-3">
          <h1 className="text-2xl font-bold sm:text-title">
            {session.name}の発言通告
          </h1>
          <p className="leading-relaxed">
            本会議で
            <GlossaryTerm term="代表質問" />や
            <GlossaryTerm term="一般質問" />
            をする議員が、前もって知らせた
            <GlossaryTerm term="発言通告" />
            の一覧です（{speakerCount}
            人）。日ごとに、質問する順に並べています。議員の名前を選ぶと、その議員のページを見られます。
          </p>
          <p className="text-sm leading-relaxed text-ink-muted">
            質問の項目は、通告の見出しだけです。実際の質問と答えの内容は、本会議の中継・録画か、後日公表される会議録で確かめてください。日程や順番は変わることがあります。
          </p>
          {summaryCount > 0 && (
            <p className="text-sm leading-relaxed">
              会議録が公表された議員（{summaryCount}
              人）は、「質問と答えの要約を読む」から、何を尋ね、だれがどう答えたかを短くまとめたものを読めます。要約は、このサイトが会議録をもとに書き直したもので、会議録の該当するページへのリンクを付けています。
            </p>
          )}
        </div>
        {days.length > 1 && (
          <nav aria-label="質問する日">
            <ul className="flex flex-wrap gap-2">
              {days.map((day) => (
                <li key={day.date}>
                  <Link
                    href={questionNoticeDayHref(session.slug, day.date)}
                    className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-bold text-primary hover:border-primary"
                  >
                    {formatMonthDayWithWeekday(day.date)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <QuestionNoticeDayList
        days={days}
        renderExtra={(item) =>
          item.summary && (
            <QuestionSummaryDetails
              summary={item.summary}
              speakerName={item.speakerName}
            />
          )
        }
      />

      <section aria-labelledby="question-source" className="space-y-3">
        <h2 id="question-source" className="text-xl font-bold">
          出典
        </h2>
        <p className="leading-relaxed">
          日・順位・氏名・会派・質問の項目は、長野県議会が公表している発言通告をまとめたものです。会派は、県議会のページの略称のまま載せています。質問と答えの要約の出典（会議録とそのページ）は、それぞれの要約の終わりに載せています。
        </p>
        <ul className="space-y-2">
          <li className="space-y-1">
            <a
              href={source.url}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトの、発言通告のページ
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
            {source.lastConfirmedOn && (
              <p className="text-sm text-ink-muted">
                最終確認日: {formatJapaneseDate(source.lastConfirmedOn)}
              </p>
            )}
          </li>
          <li>
            <a
              href={ASSEMBLY_LIVE_URL}
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              県議会のサイトの、本会議の中継・録画のページ
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          </li>
        </ul>
        <p className="text-sm text-ink-muted">
          内容に誤りを見つけたら、
          <a
            href={ISSUES_URL}
            className="text-primary underline underline-offset-4"
          >
            GitHub の Issue
          </a>
          でお知らせください。
        </p>
      </section>

      <p>
        <Link
          href={sessionHref(session.slug)}
          className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {session.name}のページへ
        </Link>
      </p>
    </div>
  );
}
