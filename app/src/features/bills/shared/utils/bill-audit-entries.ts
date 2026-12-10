import type {
  AuditLogActor,
  AuditLogEntry,
} from "#src/features/audit-log/shared/types/audit-log-entry.ts";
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

/** 公開・非公開にした議案ごとの、操作の記録。 */
export function billPublishAuditEntries(
  actor: AuditLogActor,
  bills: BillForAudit[],
  action: "bill_published" | "bill_unpublished"
): AuditLogEntry[] {
  return bills.map((bill) => ({
    actor,
    action,
    target: { type: "bill", id: bill.id, label: formatBillAuditLabel(bill) },
  }));
}
