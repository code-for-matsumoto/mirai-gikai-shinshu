import {
  CircleCheck,
  CircleMinus,
  CircleX,
  Hourglass,
  type LucideIcon,
  RefreshCcw,
} from "lucide-react";
import type { PetitionResult } from "../../shared/types/petition-values.ts";
import {
  PETITION_PENDING_LABEL,
  PETITION_RESULT_LABELS,
} from "../../shared/utils/petition-labels.ts";

/*
 * 請願・陳情の審査の結果の札。議案の札（BillStatusBadge）と同じ見た目にそろえる。
 * 色だけに頼らず、アイコンと文字で見分けられるようにする。
 * 採択などに「良い」印象の色（緑）は使わない。結果に価値の判断をのせないため。
 */
const RESULT_STYLES: Record<
  PetitionResult | "pending",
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
  withdrawn: {
    icon: CircleMinus,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
  unfinished: {
    icon: CircleMinus,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
};

export function PetitionResultBadge({
  result,
  size = "sm",
}: {
  result: PetitionResult | null;
  size?: "sm" | "md";
}) {
  const { icon: Icon, className } = RESULT_STYLES[result ?? "pending"];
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
      {result === null
        ? PETITION_PENDING_LABEL
        : PETITION_RESULT_LABELS[result]}
    </span>
  );
}
