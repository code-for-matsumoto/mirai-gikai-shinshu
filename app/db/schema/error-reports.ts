import { sql } from "void/db";
import { check, index, integer, sqliteTable, text } from "void/schema-d1";
import { ERROR_REPORT_STATUSES } from "#src/features/error-reports/shared/types/error-report-values.ts";
import {
  MAX_REPORT_BODY_LENGTH,
  MAX_REPORT_NOTE_LENGTH,
  MAX_REPORT_PAGE_PATH_LENGTH,
} from "#src/features/error-reports/shared/utils/error-report-settings.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 読んだ人からの誤りの報告（公開ページのフォームから、POST /api/error-reports で受ける）。
 *
 * 送った人について持つのは、報告の本文と、報告されたページのパスだけ
 * （2026-12-11 に運営者が決めた）。名前・連絡先・IP アドレス・User-Agent・
 * リファラは持たない。列を足すときは、運営者に確かめ、プライバシーポリシーを
 * 先に書き換える。
 *
 * 対応の状態・日時・対応した管理者・メモは、管理者の作業の記録。
 * 対応済みにしてから決まった日数で消す（error-report-settings.ts）。
 */
export const errorReports = sqliteTable(
  "error_reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 報告されたページのパス（`/sessions/2026-11-regular/bills/governor-1`）。
    // 受け付けるときに、サイトの中の公開ページのパスだけに絞る。
    pagePath: text("page_path").notNull(),
    // どこが、どう違うか（根拠の資料の URL も、ここに書いてもらう）。
    body: text("body").notNull(),
    status: text("status", { enum: ERROR_REPORT_STATUSES })
      .notNull()
      .default("open"),
    createdAt: text("created_at").notNull().default(NOW),
    // 対応済みにした日時と管理者（user.id と、そのときの名前）。未対応なら空。
    resolvedAt: text("resolved_at"),
    resolvedByUserId: text("resolved_by_user_id"),
    resolvedByName: text("resolved_by_name"),
    // 管理者のメモ（確かめた結果など）。公開しない。
    adminNote: text("admin_note"),
  },
  (table) => [
    index("error_reports_status_created_at_idx").on(
      table.status,
      table.createdAt
    ),
    index("error_reports_created_at_idx").on(table.createdAt),
    check(
      "error_reports_status_check",
      isOneOf(table.status, ERROR_REPORT_STATUSES)
    ),
    check(
      "error_reports_page_path_check",
      sql`substr(${table.pagePath}, 1, 1) = '/' and substr(${table.pagePath}, 1, 2) <> '//' and length(${table.pagePath}) <= ${sql.raw(String(MAX_REPORT_PAGE_PATH_LENGTH))}`
    ),
    check(
      "error_reports_body_check",
      sql`length(trim(${table.body})) > 0 and length(${table.body}) <= ${sql.raw(String(MAX_REPORT_BODY_LENGTH))}`
    ),
    check(
      "error_reports_admin_note_check",
      sql`${table.adminNote} is null or length(${table.adminNote}) <= ${sql.raw(String(MAX_REPORT_NOTE_LENGTH))}`
    ),
    check(
      "error_reports_resolved_check",
      sql`(${table.status} = 'open') = (${table.resolvedAt} is null)`
    ),
  ]
);
