import { Link } from "@void/react";
import { ArrowRight, BookOpen, ChevronRight, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { BillCard } from "#src/features/bills/client/components/bill-card.tsx";
import { SessionStatusTag } from "#src/features/assembly-sessions/client/components/session-status-tag.tsx";
import {
  countSessionDays,
  formatMonthDayWithWeekday,
  sessionProgressPercent,
} from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { BillListRow } from "#src/features/bills/client/components/bill-list.tsx";
import { SessionList } from "#src/features/bills/client/components/session-list.tsx";
import { StatusBreakdown } from "#src/features/bills/client/components/status-breakdown.tsx";
import { BudgetSummaryCard } from "#src/features/budgets/client/components/budget-summary-card.tsx";
import { sessionHref } from "#src/features/bills/shared/utils/public-paths.ts";
import { SearchForm } from "#src/features/search/client/components/search-form.tsx";
import { RecentUpdates } from "#src/features/site-updates/client/components/recent-updates.tsx";
import { ThemeButtons } from "#src/features/themes/client/components/theme-list.tsx";
import { SITE_DESCRIPTION, SITE_NAME } from "#src/lib/site.ts";
import type { Props } from "./index.server.ts";

const FEATURED_HEADINGS = {
  in_session: "いま開かれている定例会",
  closed: "直近の定例会",
  upcoming: "次の定例会",
  unknown: "直近の定例会",
} as const;

function FeaturedSession({
  featured,
}: {
  featured: NonNullable<Props["featured"]>;
}) {
  const { session, statusCounts, dayOfSession } = featured;
  const totalDays =
    session.openedOn && session.closedOn
      ? countSessionDays(session.openedOn, session.closedOn)
      : null;
  return (
    <section aria-labelledby="featured-session" className="space-y-4">
      <SectionHeading id="featured-session">
        {FEATURED_HEADINGS[session.status]}
      </SectionHeading>
      {/*
       * 本家の「本日は国会会期中」の帯に寄せて、薄い色の面に、会期の名前・状態・
       * 進み具合・日程をまとめる。面の色は本家の青緑ではなく、藍のごく薄い色。
       */}
      <div className="space-y-5 rounded-2xl bg-brand-soft-gradient p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link
            href={sessionHref(session.slug)}
            className="text-2xl font-bold text-primary underline-offset-4 hover:underline"
          >
            {session.name}
          </Link>
          <SessionStatusTag status={session.status} />
          {session.numberLabel && (
            <span className="text-sm text-ink-muted">
              {session.numberLabel}
            </span>
          )}
        </div>

        {session.openedOn && (
          <div className="space-y-2">
            {dayOfSession !== null && totalDays !== null && (
              // 進み具合の棒。日数は下の文で書いているので、読み上げない。
              <div
                aria-hidden="true"
                className="h-2.5 overflow-hidden rounded-full bg-surface"
              >
                <div
                  className="h-full rounded-full bg-brand-gradient"
                  style={{
                    width: `${sessionProgressPercent(dayOfSession, totalDays)}%`,
                  }}
                />
              </div>
            )}
            <dl className="flex justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <dt className="text-sm font-bold text-ink-muted">開会</dt>
                <dd className="font-bold">
                  {formatMonthDayWithWeekday(session.openedOn)}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-end gap-x-2">
                <dt className="text-sm font-bold text-ink-muted">閉会</dt>
                <dd className="font-bold">
                  {session.closedOn
                    ? formatMonthDayWithWeekday(session.closedOn)
                    : "未定"}
                </dd>
              </div>
            </dl>
          </div>
        )}
        {session.openedOn && session.closedOn && (
          <p className="text-sm leading-relaxed text-ink-muted">
            会期は{totalDays}日間
            {dayOfSession !== null && (
              <>
                。今日は<strong className="text-ink">{dayOfSession}日目</strong>
                です
              </>
            )}
            。日ごとの日程は
            <a
              href={session.sourceUrl}
              className="inline-flex items-center gap-0.5 text-primary underline underline-offset-4"
            >
              県議会のサイト
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
            で確かめられます。
          </p>
        )}

        {statusCounts.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-bold">議案のいまの状況</h3>
            <StatusBreakdown sessionSlug={session.slug} counts={statusCounts} />
          </div>
        )}

        <Link
          href={sessionHref(session.slug)}
          className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-gradient px-5 py-3 font-bold text-primary-ink"
        >
          議案の一覧を見る（{session.billCount}件）
          <ArrowRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
    </section>
  );
}

/** トップの欄の見出し（本家の欄の見出しと同じ大きさ）と、その下の短い説明。 */
function SectionHeading({
  id,
  description,
  children,
}: {
  id: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h2 id={id} className="text-xl font-bold sm:text-2xl">
        {children}
      </h2>
      {description && <p className="text-sm text-ink-muted">{description}</p>}
    </div>
  );
}

/**
 * テーマから探す。本家のトップの「カテゴリのタブ」にあたる。
 * 並びは運営者が決めた並び順（件数の多い順にしない）。
 */
function ThemeSection({ themes }: { themes: Props["themes"] }) {
  if (themes.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="find-by-theme" className="space-y-4">
      <SectionHeading
        id="find-by-theme"
        description="議案の番号を知らなくても、関心のあることから探せます。"
      >
        テーマから探す
      </SectionHeading>
      <ThemeButtons themes={themes} />
      <p>
        <MoreLink href="/themes">テーマの説明を見る</MoreLink>
      </p>
    </section>
  );
}

/**
 * 注目の議案。運営者が管理画面で指定した、公開している議案（新しく指定した順に6件まで）。
 * 指定がなければ、この欄は出さない（空の見出しを出さない）。
 * 本家の「注目の法案」と同じく、大きなカードを1列に並べる。
 */
function FeaturedBills({ bills }: { bills: Props["featuredBills"] }) {
  if (bills.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="featured-bills" className="space-y-4">
      <SectionHeading
        id="featured-bills"
        description="暮らしへの関わりが大きいものなどを、このサイトの運営者が選んでいます。"
      >
        注目の議案
      </SectionHeading>
      <ul className="space-y-4">
        {bills.map((card) => (
          <li key={`${card.session.slug}-${card.bill.slug}`}>
            <BillCard card={card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 当初予算。公開しているうち、いちばん新しい年度の要点と、年度のページへのリンク。
 * 公開している予算がなければ、この欄は出さない。
 */
function BudgetSection({ budget }: { budget: Props["budget"] }) {
  if (!budget) {
    return null;
  }
  return (
    <section aria-labelledby="budget" className="space-y-4">
      <SectionHeading
        id="budget"
        description="何にいくら使うのかを、分野ごとにまとめています。"
      >
        県のお金の使いみち（当初予算）
      </SectionHeading>
      <BudgetSummaryCard summary={budget} />
      <p>
        <MoreLink href="/budgets">ほかの年度の当初予算を見る</MoreLink>
      </p>
    </section>
  );
}

/** 欄の終わりの「もっと見る」のリンク（本家の欄の下のリンクと同じ、右向きの印つき）。 */
function MoreLink({
  href,
  children,
}: {
  href: "/themes" | "/budgets" | "/sessions";
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-0.5 font-bold text-primary underline underline-offset-4"
    >
      {children}
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  );
}

export default function HomePage({
  budget,
  featured,
  featuredBills,
  themes,
  recentDecisions,
  recentUpdates,
  sessions,
}: Props) {
  return (
    // 注目の議案のカードの解説を出し分けるので、ヘッダーの「くわしく」のスイッチを出す。
    <div className="space-y-14" data-explanation-levels="">
      {/*
       * サイトの説明と、検索の入口。サイトの名前はヘッダーに出ているので、
       * h1 は読み上げにだけ出す（2026-12-12 に運営者が決めた）。
       */}
      <section className="space-y-5">
        <h1 className="sr-only">{SITE_NAME}</h1>
        <p className="leading-relaxed text-ink-muted">{SITE_DESCRIPTION}</p>
        <div className="space-y-4 rounded-2xl bg-surface p-5 sm:p-6">
          <SearchForm />
          <p>
            <Link
              href="/glossary"
              className="inline-flex min-h-11 items-center gap-1.5 font-bold text-primary underline underline-offset-4"
            >
              <BookOpen aria-hidden="true" className="size-4" />
              はじめての方へ: 県議会のしくみと用語
            </Link>
          </p>
        </div>
      </section>

      {featured ? (
        <FeaturedSession featured={featured} />
      ) : (
        <p>議案の情報を準備しています。</p>
      )}

      <ThemeSection themes={themes} />

      <FeaturedBills bills={featuredBills} />

      <BudgetSection budget={budget} />

      {recentDecisions.length > 0 && (
        <section aria-labelledby="recent-decisions" className="space-y-4">
          <SectionHeading id="recent-decisions">
            最近議決された議案
          </SectionHeading>
          <ul className="space-y-3">
            {recentDecisions.map(({ session, bill }) => (
              <BillListRow
                key={`${session.slug}-${bill.slug}`}
                sessionSlug={session.slug}
                sessionName={session.name}
                bill={bill}
              />
            ))}
          </ul>
        </section>
      )}

      <RecentUpdates updates={recentUpdates} />

      {sessions.length > 0 && (
        // 本家のトップの「過去の国会」の欄と同じく、少し濃い地の帯にする。
        <section
          aria-labelledby="sessions"
          className="-mx-4 -mb-14 space-y-4 bg-surface-muted px-4 pt-8 pb-14 sm:-mx-8 sm:px-8"
        >
          <SectionHeading id="sessions">定例会・臨時会</SectionHeading>
          <SessionList sessions={sessions.slice(0, 4)} />
          {sessions.length > 4 && (
            <p>
              <MoreLink href="/sessions">すべての会期を見る</MoreLink>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
