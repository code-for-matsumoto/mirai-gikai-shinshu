import { Link } from "@void/react";
import type { Href } from "void/routes";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type {
  AuditLogAction,
  AuditLogTargetType,
} from "../../shared/types/audit-log-values.ts";
import {
  AUDIT_LOG_ACTION_LABELS,
  AUDIT_LOG_TARGET_TYPE_LABELS,
} from "../../shared/utils/audit-log-labels.ts";

export type AuditLogItem = {
  id: number;
  createdAt: string;
  actorName: string;
  action: AuditLogAction;
  targetType: AuditLogTargetType;
  targetId: string;
  targetLabel: string;
};

/** 対象の管理画面の URL。管理者は一覧の画面にしかないので、リンクにしない。 */
function targetHref(log: AuditLogItem): Href | null {
  if (log.targetType === "bill" && /^[0-9]+$/.test(log.targetId)) {
    return `/admin/bills/${log.targetId}` as Href;
  }
  if (log.targetType === "roster") {
    return "/admin/roster";
  }
  // 報告は、対応済みにしてから決まった日数で消すので、開くと見つからないことがある。
  if (log.targetType === "error_report" && /^[0-9]+$/.test(log.targetId)) {
    return `/admin/error-reports/${log.targetId}` as Href;
  }
  if (log.targetType === "budget" && /^[0-9]+$/.test(log.targetId)) {
    return `/admin/budgets/${log.targetId}` as Href;
  }
  if (log.targetType === "ai_draft_batch" && /^[0-9]+$/.test(log.targetId)) {
    return `/admin/ai-drafts/batches/${log.targetId}` as Href;
  }
  return null;
}

/** 操作の記録（新しい順）。 */
export function AuditLogList({
  logs,
  now,
}: {
  logs: AuditLogItem[];
  now: Date;
}) {
  if (logs.length === 0) {
    return (
      <p className="rounded bg-surface-muted p-4">
        操作の記録はまだありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {logs.map((log) => {
        const href = targetHref(log);
        return (
          <li key={log.id} className="space-y-1 p-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-bold">
                {AUDIT_LOG_ACTION_LABELS[log.action]}
              </span>
              <span className="text-sm text-ink-muted">
                <time dateTime={log.createdAt}>
                  {formatJapanDateTime(log.createdAt, now)}
                </time>
              </span>
            </div>
            <p className="text-sm">操作した人: {log.actorName}</p>
            <p className="text-sm break-all">
              {AUDIT_LOG_TARGET_TYPE_LABELS[log.targetType]}:{" "}
              {href ? (
                <Link href={href} className="text-primary underline">
                  {log.targetLabel}
                </Link>
              ) : (
                log.targetLabel
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
