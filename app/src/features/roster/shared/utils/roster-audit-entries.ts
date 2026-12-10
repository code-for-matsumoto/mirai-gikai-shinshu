import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";

type SnapshotForAudit = { id: number; factionAsOf: string };

/** 操作の記録に残す、名簿の版を見分けるための文（「名簿の版 3（令和8年8月12日現在）」）。 */
export function formatRosterAuditLabel(snapshot: SnapshotForAudit): string {
  return `名簿の版 ${snapshot.id}（${formatJapaneseDate(snapshot.factionAsOf)}現在）`;
}

/** 名簿の版を公開した・「公開しない」にした、操作の記録。 */
export function rosterAuditEntry(
  actor: AuditLogActor,
  snapshot: SnapshotForAudit,
  action: "roster_published" | "roster_discarded"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "roster",
      id: snapshot.id,
      label: formatRosterAuditLabel(snapshot),
    },
  };
}
