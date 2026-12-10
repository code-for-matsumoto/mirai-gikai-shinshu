import type { ErrorReportStatus } from "../types/error-report-values.ts";

/** 対応の状態の表示名（管理画面）。 */
export const ERROR_REPORT_STATUS_LABELS: Record<ErrorReportStatus, string> = {
  open: "未対応",
  resolved: "対応済み",
};

/** 一覧に出す本文の頭の長さ（文字）。 */
const EXCERPT_LENGTH = 80;

/** 一覧に出す本文の頭。改行は空白にし、長ければ末尾を「…」にする。 */
export function excerptReportBody(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  return chars.length > EXCERPT_LENGTH
    ? `${chars.slice(0, EXCERPT_LENGTH).join("")}…`
    : flat;
}

/** 操作の記録の対象の名前。本文は入れない（番号とページだけ）。 */
export function formatErrorReportAuditLabel(report: {
  id: number;
  pagePath: string;
}): string {
  return `報告 #${report.id}（${report.pagePath}）`;
}
