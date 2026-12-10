import { Link } from "@void/react";
import { ArrowRight, BookOpen, ExternalLink } from "lucide-react";
import { BillCard } from "#src/features/bills/client/components/bill-card.tsx";
import { SessionStatusTag } from "#src/features/assembly-sessions/client/components/session-status-tag.tsx";
import {
  countSessionDays,
  formatMonthDayWithWeekday,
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
  return (
    <section aria-labelledby="featured-session" className="space-y-4">
      <h2 id="featured-session" className="text-xl font-bold">
        {FEATURED_HEADINGS[session.status]}
      </h2>
      <div className="space-y-5 rounded-xl border border-line p-4 sm:p-6">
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
          <dl className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-lg bg-surface-muted p-3">
              <dt className="text-sm text-ink-muted">開会</dt>
              <dd className="text-lg font-bold">
                {formatMonthDayWithWeekday(session.openedOn)}
              </dd>
            </div>
            <div className="rounded-lg bg-surface-muted p-3">
              <dt className="text-sm text-ink-muted">閉会</dt>
              <dd className="text-lg font-bold">
                {session.closedOn
                  ? formatMonthDayWithWeekday(session.closedOn)
                  : "未定"}
              </dd>
            </div>
          </dl>
        )}
        {session.openedOn && session.closedOn && (
          <p className="text-sm text-ink-muted">
            会期は{countSessionDays(session.openedOn, session.closedOn)}日間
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
          className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-brand-gradient px-4 py-3 font-bold text-primary-ink"
        >
          議案の一覧を見る（{session.billCount}件）
          <ArrowRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
    </section>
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
    <section aria-labelledby="find-by-theme" className="space-y-3">
      <div className="space-y-1">
        <h2 id="find-by-theme" className="text-xl font-bold">
          テーマから探す
        </h2>
        <p className="text-sm text-ink-muted">
          議案の番号を知らなくても、関心のあることから探せます。
        </p>
      </div>
      <ThemeButtons themes={themes} />
      <p>
        <Link
          href="/themes"
          className="text-primary underline underline-offset-4"
        >
          テーマの説明を見る
        </Link>
      </p>
    </section>
  );
}

/**
 * 注目の議案。運営者が管理画面で指定した、公開している議案（新しく指定した順に6件まで）。
 * 指定がなければ、この欄は出さない（空の見出しを出さない）。
 */
function FeaturedBills({ bills }: { bills: Props["featuredBills"] }) {
  if (bills.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="featured-bills" className="space-y-3">
      <div className="space-y-1">
        <h2 id="featured-bills" className="text-xl font-bold">
          注目の議案
        </h2>
        <p className="text-sm text-ink-muted">
          暮らしへの関わりが大きいものなどを、このサイトの運営者が選んでいます。
        </p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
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
    <section aria-labelledby="budget" className="space-y-3">
      <div className="space-y-1">
        <h2 id="budget" className="text-xl font-bold">
          県のお金の使いみち（当初予算）
        </h2>
        <p className="text-sm text-ink-muted">
          何にいくら使うのかを、分野ごとにまとめています。
        </p>
      </div>
      <BudgetSummaryCard summary={budget} />
      <p>
        <Link
          href="/budgets"
          className="text-primary underline underline-offset-4"
        >
          ほかの年度の当初予算を見る
        </Link>
      </p>
    </section>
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
    <div className="space-y-12">
      {/*
       * サイトの名前と説明、検索の入口。AI チャット（#36）を足すときは、
       * この帯の検索の近くに入口を置く。
       */}
      <section className="space-y-5 rounded-xl bg-brand-gradient px-5 py-7 text-primary-ink sm:px-8">
        <div className="space-y-3">
          <h1 className="text-2xl font-bold sm:text-3xl">{SITE_NAME}</h1>
          <p className="leading-relaxed">{SITE_DESCRIPTION}</p>
        </div>
        <SearchForm tone="onBrand" />
        <p>
          <Link
            href="/glossary"
            className="inline-flex items-center gap-1 underline underline-offset-4"
          >
            <BookOpen aria-hidden="true" className="size-4" />
            はじめての方へ: 県議会のしくみと用語
          </Link>
        </p>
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
        <section aria-labelledby="recent-decisions" className="space-y-2">
          <h2 id="recent-decisions" className="text-xl font-bold">
            最近議決された議案
          </h2>
          <ul className="divide-y divide-line border-y border-line">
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
        <section aria-labelledby="sessions" className="space-y-3">
          <h2 id="sessions" className="text-xl font-bold">
            定例会・臨時会
          </h2>
          <SessionList sessions={sessions.slice(0, 4)} />
          {sessions.length > 4 && (
            <p>
              <Link
                href="/sessions"
                className="text-primary underline underline-offset-4"
              >
                すべての会期を見る
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}
