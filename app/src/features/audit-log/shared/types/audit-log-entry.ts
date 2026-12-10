import type { AuditLogAction, AuditLogTargetType } from "./audit-log-values.ts";

/**
 * だれが。管理画面の操作なら、requireAdmin(c) が返した管理者をそのまま渡せる。
 * 手元のコマンド（scripts/create-admin.ts）からの操作は、id を null にする。
 */
export type AuditLogActor = { id: string | null; name: string };

/** 何に対して。label は、記録を読む人が対象を見分けられる文（名前・件名など）。 */
export type AuditLogTarget = {
  type: AuditLogTargetType;
  id: string | number;
  label: string;
};

/** 記録する1件。パスワード・2要素認証の秘密・バックアップコード・本文は入れない。 */
export type AuditLogEntry = {
  actor: AuditLogActor;
  action: AuditLogAction;
  target: AuditLogTarget;
};
