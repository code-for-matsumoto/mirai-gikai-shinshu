import { z } from "zod";
import { ERROR_REPORT_STATUSES } from "../types/error-report-values.ts";

/** 誤りの報告の一覧の、1ページの件数。 */
export const ERROR_REPORTS_PER_PAGE = 50;

/** 一覧の絞り込み。既定は未対応だけ。all はすべて。 */
export const ERROR_REPORT_FILTERS = [...ERROR_REPORT_STATUSES, "all"] as const;
export type ErrorReportFilter = (typeof ERROR_REPORT_FILTERS)[number];

/**
 * 一覧の画面のクエリ（?status=resolved&page=2）。読めない値は既定に戻す
 * （URL を手で直されても、画面がエラーにならないように）。
 */
export const errorReportQuerySchema = z.object({
  status: z.enum(ERROR_REPORT_FILTERS).catch("open").default("open"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

/** 件数から、ページの数（報告がなくても1）。 */
export function countReportPages(total: number): number {
  return Math.max(1, Math.ceil(total / ERROR_REPORTS_PER_PAGE));
}

/** 絞り込みとページを、リンクの URL にする。既定の値はクエリに入れない。 */
export function errorReportListHref(query: {
  status?: ErrorReportFilter;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (query.status && query.status !== "open") {
    params.set("status", query.status);
  }
  if (query.page && query.page > 1) {
    params.set("page", String(query.page));
  }
  const search = params.toString();
  return search ? `/admin/error-reports?${search}` : "/admin/error-reports";
}
