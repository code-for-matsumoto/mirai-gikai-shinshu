import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import type { AuditLogAction } from "#src/features/audit-log/shared/types/audit-log-values.ts";
import type { BillNumberSeries } from "../types/bill-values.ts";
import { formatBillNumber } from "./bill-number.ts";

type BillForAudit = {
  id: number;
  numberSeries: BillNumberSeries;
  number: number;
  title: string;
};

/** 操作の記録に残す、議案を見分けるための文（「第1号 長野県○○条例案」）。 */
export function formatBillAuditLabel(bill: BillForAudit): string {
  return `${formatBillNumber({ series: bill.numberSeries, number: bill.number })} ${bill.title}`;
}

/** 議案を対象にする操作（議案・解説の公開の状態、AI の下書き、訂正の記録、プレビューの URL）。 */
export type BillAuditAction = Exclude<
  Extract<
    AuditLogAction,
    | `bill_${string}`
    | `explanation_${string}`
    | `ai_draft_${string}`
    | `preview_${string}`
    | "correction_added"
  >,
  `ai_draft_batch_${string}`
>;

/**
 * 議案を対象にする操作の記録。detail は、議案のどの部分か（「解説（ふつう）」など）。
 * 本文は入れない。
 */
export function billAuditEntry(
  actor: AuditLogActor,
  bill: BillForAudit,
  action: BillAuditAction,
  detail?: string
): AuditLogEntry {
  const label = formatBillAuditLabel(bill);
  return {
    actor,
    action,
    target: {
      type: "bill",
      id: bill.id,
      label: detail ? `${label}（${detail}）` : label,
    },
  };
}

/** 公開・非公開にした議案ごとの、操作の記録。 */
export function billPublishAuditEntries(
  actor: AuditLogActor,
  bills: BillForAudit[],
  action: "bill_published" | "bill_unpublished"
): AuditLogEntry[] {
  return bills.map((bill) => billAuditEntry(actor, bill, action));
}
