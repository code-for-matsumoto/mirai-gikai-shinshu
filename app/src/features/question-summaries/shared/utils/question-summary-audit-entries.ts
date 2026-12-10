import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { QUESTION_KIND_LABELS } from "#src/features/question-notices/shared/utils/question-notice-labels.ts";

/**
 * 操作の記録に残す、要約を見分けるための文（「令和8年11月定例会の一般質問（見本 太郎）の要約」）。
 * 要約と会議録の本文は入れない。
 */
export function formatQuestionSummaryAuditLabel(input: {
  sessionName: string;
  kind: QuestionKind;
  speakerName: string;
}): string {
  return `${input.sessionName}の${QUESTION_KIND_LABELS[input.kind]}（${input.speakerName}）の要約`;
}

export type QuestionSummaryAuditAction =
  | "question_summary_published"
  | "question_summary_updated"
  | "question_summary_unpublished"
  | "question_summary_ai_started"
  | "question_summary_ai_imported";

/** 要約の公開・更新・非公開、AI の起動・取り込みの、操作の記録。 */
export function questionSummaryAuditEntry(
  actor: AuditLogActor,
  input: {
    summaryId: number;
    sessionName: string;
    kind: QuestionKind;
    speakerName: string;
  },
  action: QuestionSummaryAuditAction
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "question_summary",
      id: input.summaryId,
      label: formatQuestionSummaryAuditLabel(input),
    },
  };
}
