/**
 * 誤りの報告（error_reports）の列が取りうる値。
 * DB の CHECK 制約と TypeScript の型の両方を、この配列から作る。
 * 表示名は ../utils/error-report-labels.ts。
 */

/** 対応の状態。open は未対応、resolved は対応済み。 */
export const ERROR_REPORT_STATUSES = ["open", "resolved"] as const;
export type ErrorReportStatus = (typeof ERROR_REPORT_STATUSES)[number];
