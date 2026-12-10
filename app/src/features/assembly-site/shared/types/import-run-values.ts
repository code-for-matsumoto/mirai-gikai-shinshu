/**
 * 取り込みの実行の記録（assembly_site_import_runs）の列が取りうる値。
 * DB の CHECK 制約と TypeScript の型の両方を、この配列から作る。
 */

/** 何が起動したか。定期実行（cron）か、管理者が手で起動したか。 */
export const IMPORT_RUN_TRIGGERS = ["cron", "admin"] as const;
export type ImportRunTrigger = (typeof IMPORT_RUN_TRIGGERS)[number];

/**
 * 実行の状態。
 * - running: 実行中（起動を受け付けてから、終わるまで）
 * - succeeded: 最後まで進んだ（読めなかったページがあっても、ここになる。
 *   ページごとの結果は取得記録 fetch_records を見る）
 * - failed: 途中で止まった
 */
export const IMPORT_RUN_STATUSES = ["running", "succeeded", "failed"] as const;
export type ImportRunStatus = (typeof IMPORT_RUN_STATUSES)[number];
