import { Link } from "@void/react";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { DashboardCards } from "#src/features/admin/client/components/dashboard-cards.tsx";
import { VoteDaySteps } from "#src/features/admin/client/components/vote-day-steps.tsx";
import { ImportHealthPanel } from "#src/features/assembly-site/client/components/import-health-panel.tsx";
import { SessionOverviewList } from "#src/features/assembly-sessions/client/components/session-overview-list.tsx";
import type { Props } from "./index.server.ts";

export default function AdminTopPage({
  shell,
  drafts,
  recentSessions,
  sessionCount,
  latestRun,
  importHealth,
  now,
}: Props) {
  return (
    <AdminShell
      shell={shell}
      title="管理画面"
      description={
        <p>県議会サイトから取り込んだ会期と議案を確かめ、公開します。</p>
      }
    >
      <ImportHealthPanel health={importHealth} now={new Date(now)} />

      <DashboardCards
        pendingCandidates={shell.pendingCandidates}
        drafts={drafts}
        openErrorReports={shell.openErrorReports}
        latestRun={latestRun}
        now={new Date(now)}
      />

      <section aria-labelledby="recent-sessions-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="recent-sessions-heading" className="text-lg font-bold">
            最近の会期
          </h2>
          {sessionCount > recentSessions.length && (
            <Link
              href="/admin/sessions"
              className="text-sm text-primary underline underline-offset-4"
            >
              すべての会期（{sessionCount}件）
            </Link>
          )}
        </div>
        <SessionOverviewList sessions={recentSessions} />
      </section>

      <VoteDaySteps />

      <p className="text-sm text-ink-muted">
        開発用:{" "}
        <Link
          href="/admin/smoke-check"
          className="text-primary underline underline-offset-4"
        >
          疎通確認のページ
        </Link>
      </p>
    </AdminShell>
  );
}
