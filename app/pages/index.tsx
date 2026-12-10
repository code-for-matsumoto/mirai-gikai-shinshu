import { Link } from "@void/react";
import { ArrowRight, BookOpen, ExternalLink } from "lucide-react";
import { SessionStatusTag } from "#src/features/assembly-sessions/client/components/session-status-tag.tsx";
import {
  countSessionDays,
  formatMonthDayWithWeekday,
} from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { BillListRow } from "#src/features/bills/client/components/bill-list.tsx";
import { SessionList } from "#src/features/bills/client/components/session-list.tsx";
import { StatusBreakdown } from "#src/features/bills/client/components/status-breakdown.tsx";
import { sessionHref } from "#src/features/bills/shared/utils/public-paths.ts";
import { RecentUpdates } from "#src/features/site-updates/client/components/recent-updates.tsx";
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

export default function HomePage({
  featured,
  recentDecisions,
  recentUpdates,
  sessions,
}: Props) {
  return (
    <div className="space-y-12">
      <section className="space-y-3 rounded-xl bg-brand-gradient px-5 py-7 text-primary-ink sm:px-8">
        <h1 className="text-2xl font-bold sm:text-3xl">{SITE_NAME}</h1>
        <p className="leading-relaxed">{SITE_DESCRIPTION}</p>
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

      <RecentUpdates updates={recentUpdates} />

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
