import {
  CircleCheck,
  CircleHelp,
  CircleMinus,
  CircleX,
  FileText,
  Hourglass,
  type LucideIcon,
  RefreshCcw,
} from "lucide-react";
import type { BillStatus } from "../../shared/types/bill-status-values.ts";
import type { BillResult } from "../../shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "../../shared/utils/bill-labels.ts";
import { BILL_STATUS_LABELS } from "../../shared/utils/bill-status.ts";

/*
 * 議案のいまの状況の札。色だけに頼らず、アイコンと文字で見分けられるようにする。
 * 可決などに「良い」印象の色（緑）は使わない。結果に価値の判断をのせないため。
 */
const STATUS_STYLES: Record<
  BillStatus,
  { icon: LucideIcon; className: string }
> = {
  pending: {
    icon: Hourglass,
    className: "border-caution-line bg-caution-surface text-caution",
  },
  adopted: {
    icon: CircleCheck,
    className: "border-primary/40 bg-primary/5 text-primary",
  },
  rejected: {
    icon: CircleX,
    className: "border-danger/50 bg-danger/5 text-danger",
  },
  continued: {
    icon: RefreshCcw,
    className: "border-caution-line bg-caution-surface text-caution",
  },
  ended: {
    icon: CircleMinus,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
  reported: {
    icon: FileText,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
  unrecorded: {
    icon: CircleHelp,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
};

/** 札に出す文字。結果があれば県議会の語（原案可決など）、なければ状況の名前。 */
export function billStatusText(
  status: BillStatus,
  result: BillResult | null
): string {
  return result === null
    ? BILL_STATUS_LABELS[status]
    : BILL_RESULT_LABELS[result];
}

export function BillStatusBadge({
  status,
  result,
  size = "sm",
}: {
  status: BillStatus;
  result: BillResult | null;
  size?: "sm" | "md";
}) {
  const { icon: Icon, className } = STATUS_STYLES[status];
  const sizeClass =
    size === "md" ? "gap-1.5 px-3 py-1 text-base" : "gap-1 px-2 py-0.5 text-sm";
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border font-bold ${sizeClass} ${className}`}
    >
      <Icon
        aria-hidden="true"
        className={size === "md" ? "size-5" : "size-4"}
      />
      {billStatusText(status, result)}
    </span>
  );
}

/** 状況ごとのアイコン（件数の内訳などに使う）。 */
export function BillStatusIcon({
  status,
  className,
}: {
  status: BillStatus;
  className?: string;
}) {
  const { icon: Icon } = STATUS_STYLES[status];
  return <Icon aria-hidden="true" className={className} />;
}
