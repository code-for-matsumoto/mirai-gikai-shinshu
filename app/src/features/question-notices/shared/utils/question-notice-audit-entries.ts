import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";

/** 操作の記録に残す、発言通告の版を見分けるための文（「令和8年11月定例会の発言通告（版 3）」）。 */
export function formatQuestionNoticeAuditLabel(input: {
  snapshotId: number;
  sessionName: string;
}): string {
  return `${input.sessionName}の発言通告（版 ${input.snapshotId}）`;
}

/** 発言通告の版を公開した・非公開に戻した・「公開しない」にした、操作の記録。 */
export function questionNoticeAuditEntry(
  actor: AuditLogActor,
  input: { snapshotId: number; sessionName: string },
  action:
    | "question_notices_published"
    | "question_notices_unpublished"
    | "question_notices_discarded"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "question_notices",
      id: input.snapshotId,
      label: formatQuestionNoticeAuditLabel(input),
    },
  };
}
