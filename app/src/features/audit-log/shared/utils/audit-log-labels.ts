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
  explanation_published: "解説を公開",
  explanation_updated: "公開している解説を更新",
  explanation_unpublished: "解説を非公開に",
  ai_draft_started: "AI に解説の下書きを作らせた",
  ai_draft_imported: "AI の下書きを解説に取り込んだ",
  correction_added: "訂正の記録を追加",
  preview_created: "プレビューの URL を作成",
  preview_recreated: "プレビューの URL を作り直し",
  preview_deleted: "プレビューの URL を削除",
  roster_published: "名簿の版を公開",
  roster_discarded: "名簿の版を「公開しない」に",
  petition_published: "請願・陳情を公開",
  petition_unpublished: "請願・陳情を非公開に",
  error_report_resolved: "誤りの報告を対応済みに",
  error_report_reopened: "誤りの報告を未対応に戻す",
  bill_featured: "注目の議案に指定",
  bill_unfeatured: "注目の議案から外す",
  theme_created: "テーマを追加",
  theme_updated: "テーマを編集",
  theme_deleted: "テーマを削除",
  question_notices_published: "発言通告の版を公開",
  question_notices_unpublished: "発言通告の版を非公開に",
  question_notices_discarded: "発言通告の版を「公開しない」に",
  budget_published: "当初予算を公開",
  budget_updated: "公開している当初予算を更新",
  budget_unpublished: "当初予算を非公開に",
};

/** 対象の種類の表示名。 */
export const AUDIT_LOG_TARGET_TYPE_LABELS: Record<AuditLogTargetType, string> =
  {
    admin: "管理者",
    bill: "議案",
    roster: "名簿",
    petition: "請願・陳情",
    error_report: "誤りの報告",
    theme: "テーマ",
    question_notices: "発言通告",
    budget: "当初予算",
  };
