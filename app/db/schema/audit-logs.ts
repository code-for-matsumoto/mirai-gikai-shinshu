import { sql } from "void/db";
import { check, index, integer, sqliteTable, text } from "void/schema-d1";
import {
  AUDIT_LOG_ACTIONS,
  AUDIT_LOG_TARGET_TYPES,
} from "#src/features/audit-log/shared/types/audit-log-values.ts";
import { isOneOf } from "./sql-checks.ts";

/**
 * 操作の記録。だれが・いつ・何を・何に対してしたかを、操作ごとに1行残す。
 * パスワード・2要素認証の秘密・バックアップコード・解説の本文は入れない。
 *
 * だれが・何に対しての名前は、そのときの値を写して残す（あとで名前が変わったり、
 * 行が消えたりしても、記録が読めるように）。そのため user の表への外部キーは張らない。
 */
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 操作した管理者の user.id。手元のコマンド（scripts/create-admin.ts）からの操作は空。
    actorUserId: text("actor_user_id"),
    actorName: text("actor_name").notNull(),
    action: text("action", { enum: AUDIT_LOG_ACTIONS }).notNull(),
    targetType: text("target_type", { enum: AUDIT_LOG_TARGET_TYPES }).notNull(),
    // 管理者なら user.id、議案なら bills.id（文字列にして入れる）。
    targetId: text("target_id").notNull(),
    // 管理者なら名前とメールアドレス、議案なら番号と件名。
    targetLabel: text("target_label").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
  },
  (table) => [
    index("audit_logs_created_at_idx").on(table.createdAt),
    index("audit_logs_target_idx").on(table.targetType, table.targetId),
    check("audit_logs_action_check", isOneOf(table.action, AUDIT_LOG_ACTIONS)),
    check(
      "audit_logs_target_type_check",
      isOneOf(table.targetType, AUDIT_LOG_TARGET_TYPES)
    ),
  ]
);
