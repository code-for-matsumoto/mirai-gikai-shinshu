import { Link } from "@void/react";
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  TriangleAlert,
} from "lucide-react";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { REPOSITORY_URL } from "#src/lib/site.ts";
import type {
  ImportHealth,
  ImportHealthIssue,
} from "../../shared/utils/assess-import-health.ts";

/** 復旧の手順（リポジトリの文書）。 */
const RECOVERY_PROCEDURE_URL = `${REPOSITORY_URL}/blob/develop/docs/shinshu/recovery-procedure.md`;

const ISSUE_STYLES: Record<ImportHealthIssue["level"], string> = {
  danger: "border-danger",
  warning: "border-caution-line bg-caution-surface",
};

function IssueItem({ issue }: { issue: ImportHealthIssue }) {
  const danger = issue.level === "danger";
  return (
    <li
      className={`space-y-1 rounded border-2 p-3 ${ISSUE_STYLES[issue.level]}`}
    >
      <p
        className={`flex items-start gap-1.5 font-bold ${danger ? "text-danger" : "text-caution"}`}
      >
        {danger ? (
          <CircleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
        ) : (
          <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
        )}
        <span>
          <span className="sr-only">{danger ? "要対応: " : "注意: "}</span>
          {issue.title}
        </span>
      </p>
      <p className="text-sm">{issue.detail}</p>
      <Link
        href={issue.href}
        className="inline-flex min-h-11 items-center gap-1 text-sm text-primary underline underline-offset-4"
      >
        {issue.href === "/admin/imports"
          ? "取り込みの記録を見る"
          : "失敗した取得の記録を見る"}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </li>
  );
}

/**
 * 管理画面のトップの「取り込みの状態」。気づくべきこと（失敗・止まった実行・
 * 続けて読めないページ）を並べる。なければ「問題は見つかっていません」と、何を確かめたかを出す。
 */
export function ImportHealthPanel({
  health,
  now,
}: {
  health: ImportHealth;
  now: Date;
}) {
  const ok = health.issues.length === 0;
  return (
    <section aria-labelledby="import-health-heading" className="space-y-3">
      <h2 id="import-health-heading" className="text-lg font-bold">
        取り込みの状態
      </h2>
      {ok ? (
        <div className="space-y-1 rounded border border-line-strong p-3">
          <p className="flex items-center gap-1.5 font-bold">
            <CircleCheck aria-hidden="true" className="size-4 text-primary" />
            問題は見つかっていません
          </p>
          <ul className="list-disc space-y-0.5 pl-6 text-sm text-ink-muted">
            <li>
              最後に完了した取り込み:{" "}
              {health.lastSucceededAt
                ? formatJapanDateTime(health.lastSucceededAt, now)
                : "なし"}
            </li>
            <li>
              最近{health.lookbackDays}日の取得（{health.checkedFetches}
              件）で、いまも読めないページはありません
            </li>
          </ul>
        </div>
      ) : (
        <ul className="space-y-2">
          {health.issues.map((issue) => (
            <IssueItem key={issue.kind} issue={issue} />
          ))}
        </ul>
      )}
      <p className="text-sm text-ink-muted">
        直し方は、開発の担当が{" "}
        <ExternalLink href={RECOVERY_PROCEDURE_URL}>復旧の手順</ExternalLink>{" "}
        を見ます。
      </p>
    </section>
  );
}
