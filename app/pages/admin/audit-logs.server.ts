import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import {
  countAuditLogs,
  findAuditLogs,
} from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import {
  AUDIT_LOGS_PER_PAGE,
  auditLogQuerySchema,
  countPages,
} from "#src/features/audit-log/shared/utils/audit-log-query.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const query = auditLogQuerySchema.parse(c.req.query());
  const total = await countAuditLogs(db, { targetType: query.target });
  const pages = countPages(total);
  const page = Math.min(query.page, pages);
  const [shell, logs] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findAuditLogs(db, {
      limit: AUDIT_LOGS_PER_PAGE,
      offset: (page - 1) * AUDIT_LOGS_PER_PAGE,
      targetType: query.target,
    }),
  ]);
  return {
    shell,
    target: query.target ?? null,
    page,
    pages,
    total,
    logs: logs.map((log) => ({
      id: log.id,
      createdAt: log.createdAt,
      actorName: log.actorName,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      targetLabel: log.targetLabel,
    })),
    now: new Date().toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "操作の記録 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
