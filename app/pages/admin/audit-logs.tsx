import { Link } from "@void/react";
import type { Href } from "void/routes";
import { AdminShell } from "#src/features/admin/client/components/admin-shell.tsx";
import { buttonClassName } from "#src/features/admin/client/components/action-form.tsx";
import { AuditLogList } from "#src/features/audit-log/client/components/audit-log-list.tsx";
import { AUDIT_LOG_TARGET_TYPES } from "#src/features/audit-log/shared/types/audit-log-values.ts";
import { AUDIT_LOG_TARGET_TYPE_LABELS } from "#src/features/audit-log/shared/utils/audit-log-labels.ts";
import { auditLogHref } from "#src/features/audit-log/shared/utils/audit-log-query.ts";
import type { Props } from "./audit-logs.server.ts";

const TAB_CLASS =
  "inline-flex min-h-11 items-center rounded border px-3 text-sm aria-[current=page]:border-primary aria-[current=page]:font-bold aria-[current=page]:text-primary border-line-strong";

export default function AdminAuditLogsPage({
  shell,
  target,
  page,
  pages,
  total,
  logs,
  now,
}: Props) {
  const tabs = [
    { value: undefined, label: "すべて" },
    ...AUDIT_LOG_TARGET_TYPES.map((value) => ({
      value,
      label: AUDIT_LOG_TARGET_TYPE_LABELS[value],
    })),
  ];
  return (
    <AdminShell
      shell={shell}
      title="操作の記録"
      description={
        <p>
          管理者の追加・停止・再開、2要素認証の解除、パスワードの変更（変えた事実だけ）、議案と解説と名簿の公開・非公開、AI
          の下書きの起動と取り込み、訂正の記録の追加、プレビューの URL
          の作成と削除、誤りの報告を対応済みにした・未対応に戻したことを、だれがいつ行ったかを残しています。パスワードや2要素認証の秘密、解説や訂正や誤りの報告の本文は残しません。
        </p>
      }
    >
      <nav aria-label="操作の記録の絞り込み" className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={auditLogHref({ target: tab.value }) as Href}
            className={TAB_CLASS}
            aria-current={
              (target ?? undefined) === tab.value ? "page" : undefined
            }
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-ink-muted">
        {total}件（{page} / {pages}ページ）
      </p>
      <AuditLogList logs={logs} now={new Date(now)} />
      {pages > 1 && (
        <nav aria-label="ページ" className="flex flex-wrap gap-2">
          {page > 1 && (
            <Link
              href={
                auditLogHref({
                  target: target ?? undefined,
                  page: page - 1,
                }) as Href
              }
              className={buttonClassName()}
            >
              新しい記録へ
            </Link>
          )}
          {page < pages && (
            <Link
              href={
                auditLogHref({
                  target: target ?? undefined,
                  page: page + 1,
                }) as Href
              }
              className={buttonClassName()}
            >
              古い記録へ
            </Link>
          )}
        </nav>
      )}
    </AdminShell>
  );
}
