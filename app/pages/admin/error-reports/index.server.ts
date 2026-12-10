import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import {
  countErrorReports,
  findErrorReportsForAdmin,
} from "#src/features/error-reports/server/repositories/error-report-repository.ts";
import { excerptReportBody } from "#src/features/error-reports/shared/utils/error-report-labels.ts";
import {
  countReportPages,
  ERROR_REPORTS_PER_PAGE,
  errorReportQuerySchema,
} from "#src/features/error-reports/shared/utils/error-report-query.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const query = errorReportQuerySchema.parse(c.req.query());
  const status = query.status === "all" ? undefined : query.status;
  const total = await countErrorReports(db, { status });
  const pages = countReportPages(total);
  const page = Math.min(query.page, pages);
  const [shell, reports] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findErrorReportsForAdmin(db, {
      status,
      limit: ERROR_REPORTS_PER_PAGE,
      offset: (page - 1) * ERROR_REPORTS_PER_PAGE,
    }),
  ]);
  return {
    shell,
    filter: query.status,
    page,
    pages,
    total,
    // 一覧には本文の頭だけを渡す（全文は1件の画面で見る）。
    reports: reports.map((report) => ({
      id: report.id,
      pagePath: report.pagePath,
      excerpt: excerptReportBody(report.body),
      status: report.status,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
      hasNote: report.adminNote !== null,
    })),
    now: new Date().toISOString(),
  };
});

export const head = defineHead(() => {
  return {
    title: "誤りの報告 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
