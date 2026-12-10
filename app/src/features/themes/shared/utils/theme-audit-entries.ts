import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";

/** テーマの追加・編集・削除の記録。対象は「名前（slug）」で残す。説明の文は入れない。 */
export function themeAuditEntry(
  actor: AuditLogActor,
  theme: { id: number; slug: string; name: string },
  action: "theme_created" | "theme_updated" | "theme_deleted"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "theme",
      id: theme.id,
      label: `${theme.name}（${theme.slug}）`,
    },
  };
}
