import { Link } from "@void/react";
import { CircleAlert } from "lucide-react";
import type { SessionOverview } from "../../server/services/session-overviews.ts";

/** 会期の一覧。議案の数（下書き・公開）と、判断待ちの候補の数を並べる。 */
export function SessionOverviewList({
  sessions,
}: {
  sessions: SessionOverview[];
}) {
  if (sessions.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4">
        会期はまだありません。「取り込み」の画面から、県議会サイトを読み込んでください。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {sessions.map((session) => (
        <li key={session.id} className="space-y-1 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Link
              href={`/admin/sessions/${session.id}`}
              className="font-bold text-primary underline-offset-4 hover:underline"
            >
              {session.name}
              {session.sessionNumber !== null && (
                <span className="ml-1 font-normal text-ink-muted">
                  （第{session.sessionNumber}回）
                </span>
              )}
            </Link>
            <span className="text-sm text-ink-muted">{session.period}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <Link
              href={`/admin/bills?session=${session.id}`}
              className="text-primary underline underline-offset-4"
            >
              議案 {session.bills}件
            </Link>
            <span>
              下書き {session.drafts}件・公開 {session.published}件
            </span>
            {session.drafts > 0 && (
              <Link
                href={`/admin/bills?session=${session.id}&status=draft`}
                className="text-primary underline underline-offset-4"
              >
                下書きを確かめる
              </Link>
            )}
            {session.pendingCandidates > 0 && (
              <Link
                href="/admin/changes"
                className="inline-flex items-center gap-1 font-bold text-danger underline underline-offset-4"
              >
                <CircleAlert aria-hidden="true" className="size-4" />
                変更の候補 {session.pendingCandidates}件
              </Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
