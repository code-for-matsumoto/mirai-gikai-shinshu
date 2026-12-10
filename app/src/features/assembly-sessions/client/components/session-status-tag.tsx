import {
  CalendarCheck,
  CalendarClock,
  CalendarX,
  type LucideIcon,
  Radio,
} from "lucide-react";
import {
  ASSEMBLY_SESSION_STATUS_LABELS,
  type AssemblySessionStatus,
} from "../../shared/utils/assembly-session-status.ts";

const STYLES: Record<
  AssemblySessionStatus,
  { icon: LucideIcon; className: string }
> = {
  in_session: {
    icon: Radio,
    className: "border-primary bg-primary text-primary-ink",
  },
  upcoming: {
    icon: CalendarClock,
    className: "border-primary/40 bg-surface text-primary",
  },
  closed: {
    icon: CalendarCheck,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
  unknown: {
    icon: CalendarX,
    className: "border-line-strong bg-surface-muted text-ink-muted",
  },
};

/** 会期の状態（会期中・閉会など）の札。アイコンと文字で示す。 */
export function SessionStatusTag({
  status,
}: {
  status: AssemblySessionStatus;
}) {
  const { icon: Icon, className } = STYLES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-sm font-bold ${className}`}
    >
      <Icon aria-hidden="true" className="size-4" />
      {ASSEMBLY_SESSION_STATUS_LABELS[status]}
    </span>
  );
}
