import type {
  AuditLogAction,
  AuditLogTargetType,
} from "../types/audit-log-values.ts";

/** 操作の表示名（操作の記録の画面）。 */
export const AUDIT_LOG_ACTION_LABELS: Record<AuditLogAction, string> = {
  admin_created: "管理者を追加",
  admin_suspended: "管理者を停止",
  admin_resumed: "管理者を再開",
  admin_two_factor_reset: "ほかの管理者の2要素認証を解除",
  admin_password_reset: "ほかの管理者の仮のパスワードを設定",
  password_changed: "自分のパスワードを変更",
  two_factor_enabled: "自分の2要素認証を有効化",
  two_factor_disabled: "自分の2要素認証を解除",
  backup_codes_regenerated: "バックアップコードを作り直し",
  bill_published: "議案を公開",
  bill_unpublished: "議案を非公開に",
};

/** 対象の種類の表示名。 */
export const AUDIT_LOG_TARGET_TYPE_LABELS: Record<AuditLogTargetType, string> =
  {
    admin: "管理者",
    bill: "議案",
  };
