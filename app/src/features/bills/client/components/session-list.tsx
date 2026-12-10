import { Link } from "@void/react";
import { SessionStatusTag } from "#src/features/assembly-sessions/client/components/session-status-tag.tsx";
import { formatSessionPeriod } from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import type { SessionSummary } from "../../server/services/public-bill-pages.ts";
import { sessionHref } from "../../shared/utils/public-paths.ts";

/** 会期の一覧。新しい順に並んだものを受け取る。 */
export function SessionList({ sessions }: { sessions: SessionSummary[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {sessions.map((session) => (
        <li
          key={session.slug}
          className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-4"
        >
          <div className="min-w-0 space-y-1">
            <Link
              href={sessionHref(session.slug)}
              className="text-lg font-bold text-primary underline-offset-4 hover:underline"
            >
              {session.name}
            </Link>
            <p className="text-sm text-ink-muted">
              {[session.numberLabel, formatSessionPeriod(session)]
                .filter(Boolean)
                .join("　")}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm">
              議案 <strong className="text-base">{session.billCount}</strong>件
            </span>
            <SessionStatusTag status={session.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
