import { z } from "zod";
import { AUDIT_LOG_TARGET_TYPES } from "../types/audit-log-values.ts";

/** 操作の記録の画面の、1ページの件数。 */
export const AUDIT_LOGS_PER_PAGE = 50;

/**
 * 操作の記録の画面のクエリ（?target=admin&page=2）。読めない値は既定に戻す
 * （URL を手で直されても、画面がエラーにならないように）。
 */
export const auditLogQuerySchema = z.object({
  target: z.enum(AUDIT_LOG_TARGET_TYPES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

/** 件数から、ページの数（記録がなくても1）。 */
export function countPages(total: number): number {
  return Math.max(1, Math.ceil(total / AUDIT_LOGS_PER_PAGE));
}

/** 絞り込みとページを、リンクの URL にする。既定の値はクエリに入れない。 */
export function auditLogHref(query: {
  target?: AuditLogQuery["target"];
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (query.target) {
    params.set("target", query.target);
  }
  if (query.page && query.page > 1) {
    params.set("page", String(query.page));
  }
  const search = params.toString();
  return search ? `/admin/audit-logs?${search}` : "/admin/audit-logs";
}
