/**
 * 操作の記録（audit_logs）の列が取りうる値。
 * DB の CHECK 制約と TypeScript の型の両方を、この配列から作る。
 * 記録する操作を足すときは、ここに足して `pnpm db:generate` でマイグレーションを作り、
 * 表示名を audit-log-labels.ts に足す。
 */

/**
 * 何をしたか。
 * - admin_*: ほかの管理者に対する操作（管理者の画面）
 * - password_changed など: 自分のアカウントの操作（アカウントの画面）
 * - bill_*: 議案の公開の状態の変更
 */
export const AUDIT_LOG_ACTIONS = [
  "admin_created",
  "admin_suspended",
  "admin_resumed",
  "admin_two_factor_reset",
  "admin_password_reset",
  "password_changed",
  "two_factor_enabled",
  "two_factor_disabled",
  "backup_codes_regenerated",
  "bill_published",
  "bill_unpublished",
] as const;
export type AuditLogAction = (typeof AUDIT_LOG_ACTIONS)[number];

/** 何に対してか。 */
export const AUDIT_LOG_TARGET_TYPES = ["admin", "bill"] as const;
export type AuditLogTargetType = (typeof AUDIT_LOG_TARGET_TYPES)[number];
