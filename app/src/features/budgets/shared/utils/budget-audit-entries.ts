import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import { formatFiscalYear } from "./budget-labels.ts";

/**
 * 当初予算の操作の記録。対象の文は「令和8年度 当初予算」（年度だけ）。
 * 数字・事業の説明は残さない。
 */
export function budgetAuditEntry(
  actor: AuditLogActor,
  budget: { id: number; fiscalYear: number },
  action: "budget_published" | "budget_updated" | "budget_unpublished"
): AuditLogEntry {
  return {
    actor,
    action,
    target: {
      type: "budget",
      id: budget.id,
      label: `${formatFiscalYear(budget.fiscalYear)} 当初予算`,
    },
  };
}
