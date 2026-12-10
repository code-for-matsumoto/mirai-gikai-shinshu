import { defineHandler, defineHead, type InferProps } from "void";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { loadAdminShell } from "#src/features/admin/server/load-admin-shell.ts";
import { redirectWithNotice } from "#src/features/admin/server/redirect-with-notice.ts";
import { recordAuditLog } from "#src/features/audit-log/server/repositories/audit-log-repository.ts";
import { requireAdmin } from "#src/features/auth/server/require-admin.ts";
import { formatBillAuditLabel } from "#src/features/bills/shared/utils/bill-audit-entries.ts";
import {
  findErrorReportById,
  reopenErrorReport,
  resolveErrorReport,
  updateErrorReportNote,
} from "#src/features/error-reports/server/repositories/error-report-repository.ts";
import { findReportedBill } from "#src/features/error-reports/server/services/report-target.ts";
import { formatErrorReportAuditLabel } from "#src/features/error-reports/shared/utils/error-report-labels.ts";
import { errorReportNoteFormSchema } from "#src/features/error-reports/shared/utils/error-report-note-form.ts";
import { normalizeReportPagePath } from "#src/features/error-reports/shared/utils/report-page-path.ts";

export type Props = InferProps<typeof loader>;

export const revalidate = 0;

function reportIdOf(c: { req: { param: () => unknown } }): number | null {
  const { id } = c.req.param() as PageParams<"/admin/error-reports/[id]">;
  const parsed = z.coerce.number().int().positive().safeParse(id);
  return parsed.success ? parsed.data : null;
}

export const loader = defineHandler(async (c) => {
  const admin = requireAdmin(c);
  const reportId = reportIdOf(c);
  const report =
    reportId === null ? null : await findErrorReportById(db, reportId);
  if (!report) {
    return c.notFound();
  }
  const [shell, bill] = await Promise.all([
    loadAdminShell(db, admin, c.req.query()),
    findReportedBill(db, report.pagePath),
  ]);
  return {
    shell,
    report: {
      id: report.id,
      // 受け付けるときに確かめているが、リンクにする前にもう一度確かめる。
      pagePath: report.pagePath,
      pageLinkable:
        normalizeReportPagePath(report.pagePath) === report.pagePath,
      body: report.body,
      status: report.status,
      createdAt: report.createdAt,
      resolvedAt: report.resolvedAt,
      resolvedByName: report.resolvedByName,
      adminNote: report.adminNote,
    },
    bill: bill
      ? {
          id: bill.id,
          label: formatBillAuditLabel(bill),
          published: bill.publishStatus === "published",
        }
      : null,
    now: new Date().toISOString(),
  };
});

export const actions = {
  // 対応済みにする。記録には、対応済みにした事実だけを残す（本文は残さない）。
  resolve: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const reportId = reportIdOf(c);
    const report =
      reportId === null ? null : await findErrorReportById(db, reportId);
    if (!report) {
      return c.notFound();
    }
    const changed = await resolveErrorReport(db, report.id, admin, new Date());
    if (changed) {
      await recordAuditLog(db, {
        actor: admin,
        action: "error_report_resolved",
        target: {
          type: "error_report",
          id: report.id,
          label: formatErrorReportAuditLabel(report),
        },
      });
    }
    return redirectWithNotice(c, `/admin/error-reports/${report.id}`, {
      kind: changed ? "error_report_resolved" : "already_done",
    });
  }),

  // 未対応に戻す（対応済みにしたのが早すぎたとき）。
  reopen: defineHandler(async (c) => {
    const admin = requireAdmin(c);
    const reportId = reportIdOf(c);
    const report =
      reportId === null ? null : await findErrorReportById(db, reportId);
    if (!report) {
      return c.notFound();
    }
    const changed = await reopenErrorReport(db, report.id);
    if (changed) {
      await recordAuditLog(db, {
        actor: admin,
        action: "error_report_reopened",
        target: {
          type: "error_report",
          id: report.id,
          label: formatErrorReportAuditLabel(report),
        },
      });
    }
    return redirectWithNotice(c, `/admin/error-reports/${report.id}`, {
      kind: changed ? "error_report_reopened" : "already_done",
    });
  }),

  // 管理者のメモを保存する（空にすると消す）。メモの中身は操作の記録に残さない。
  saveNote: defineHandler.withValidator({ body: errorReportNoteFormSchema })(
    async (c, { body }) => {
      requireAdmin(c);
      const reportId = reportIdOf(c);
      const saved =
        reportId !== null &&
        (await updateErrorReportNote(db, reportId, body.note));
      if (!saved) {
        return c.notFound();
      }
      return redirectWithNotice(c, `/admin/error-reports/${reportId}`, {
        kind: "error_report_note_saved",
      });
    }
  ),
};

export const head = defineHead(() => {
  return {
    title: "誤りの報告 - 管理画面",
    meta: [{ name: "robots", content: "noindex" }],
  };
});
