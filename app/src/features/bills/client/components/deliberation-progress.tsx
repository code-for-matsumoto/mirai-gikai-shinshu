import {
  Check,
  Circle,
  CircleSlash,
  type LucideIcon,
  MapPin,
  Minus,
} from "lucide-react";
import type { ReactNode } from "react";
import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import { GlossaryTerm } from "#src/features/glossary/client/components/glossary-term.tsx";
import type { BillDeliberationStep } from "../../shared/types/bill-values.ts";
import { BILL_RESULT_LABELS } from "../../shared/utils/bill-labels.ts";
import type {
  DeliberationRecord,
  DeliberationStage,
  DeliberationStageState,
} from "../../shared/utils/deliberation-progress.ts";

/*
 * 審議の流れ（上程 → 委員会付託 → 委員会採決 → 本会議採決）を縦に並べる。
 * いまどこかを、色に加えて、アイコン・「いまここ」などの文字・
 * aria-current="step" で示す。
 */

const STEP_HEADINGS: Record<BillDeliberationStep, ReactNode> = {
  introduced: (
    <>
      本会議に
      <GlossaryTerm term="上程" />
    </>
  ),
  referred: (
    <>
      委員会に
      <GlossaryTerm term="付託" />
    </>
  ),
  committee_decided: (
    <>
      委員会で
      <GlossaryTerm term="採決" />
    </>
  ),
  decided: (
    <>
      本会議で
      <GlossaryTerm term="採決" />
    </>
  ),
};

/** 各段階で何をするか（制度の一般的な説明）。 */
const STEP_DESCRIPTIONS: Record<BillDeliberationStep, string> = {
  introduced: "知事や議員が議案を議会に出し、本会議で説明します。",
  referred: "くわしく審査するため、担当の委員会に議案を任せます。",
  committee_decided: "委員会で質疑や討論をして、賛成か反対かを決めます。",
  decided: "委員会の報告を受けて、議会としての結論を決めます。",
};

const STATE_DISPLAY: Record<
  DeliberationStageState,
  { label: string; icon: LucideIcon; marker: string; tag: string }
> = {
  done: {
    label: "済み",
    icon: Check,
    marker: "bg-primary text-primary-ink",
    tag: "text-primary",
  },
  current: {
    label: "いまここ",
    icon: MapPin,
    marker: "bg-primary text-primary-ink ring-4 ring-primary/25",
    tag: "rounded-full bg-primary px-2 py-0.5 text-primary-ink",
  },
  upcoming: {
    label: "これから",
    icon: Circle,
    marker: "border-2 border-line-strong bg-surface text-line-strong",
    tag: "text-ink-muted",
  },
  not_recorded: {
    label: "記録なし",
    icon: Minus,
    marker:
      "border-2 border-dashed border-line-strong bg-surface text-ink-muted",
    tag: "text-ink-muted",
  },
  not_applicable: {
    label: "対象外",
    icon: CircleSlash,
    marker:
      "border-2 border-dashed border-line-strong bg-surface text-ink-muted",
    tag: "text-ink-muted",
  },
};

function RecordLine({ record }: { record: DeliberationRecord }) {
  return (
    <li className="flex flex-wrap gap-x-2">
      <span>{formatJapaneseDate(record.occurredOn)}</span>
      {record.committeeName && <span>{record.committeeName}</span>}
      {record.result && (
        <span className="font-bold">
          <GlossaryTerm term={BILL_RESULT_LABELS[record.result]} />
        </span>
      )}
    </li>
  );
}

export function DeliberationProgress({
  stages,
}: {
  stages: DeliberationStage[];
}) {
  // 結論が出ていない議案。委員会の段階は県議会の一覧に載らないので、
  // 「いまここ」が実際より前の段階を指すことがある。そのことを添える。
  const hasCurrent = stages.some((stage) => stage.state === "current");
  return (
    <div className="space-y-4">
      <ol className="space-y-0">
        {stages.map((stage, index) => {
          const display = STATE_DISPLAY[stage.state];
          const Icon = display.icon;
          const isLast = index === stages.length - 1;
          const reached = stage.state === "done" || stage.state === "current";
          return (
            <li
              key={stage.step}
              aria-current={stage.state === "current" ? "step" : undefined}
              className="relative flex gap-3 pb-6 last:pb-0"
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute top-9 bottom-1 left-[17px] w-0.5 ${reached ? "bg-primary" : "bg-line"}`}
                />
              )}
              <span
                aria-hidden="true"
                className={`flex size-9 shrink-0 items-center justify-center rounded-full ${display.marker}`}
              >
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1 space-y-1 pt-1">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-bold">{STEP_HEADINGS[stage.step]}</span>
                  <span className={`text-sm font-bold ${display.tag}`}>
                    {display.label}
                  </span>
                </p>
                {stage.records.length > 0 && (
                  <ul className="space-y-0.5">
                    {stage.records.map((record) => (
                      <RecordLine
                        key={`${record.occurredOn}-${record.committeeName ?? ""}-${record.result ?? ""}`}
                        record={record}
                      />
                    ))}
                  </ul>
                )}
                <p className="text-sm text-ink-muted">
                  {STEP_DESCRIPTIONS[stage.step]}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {hasCurrent && (
        <p className="text-sm text-ink-muted">
          県議会のサイトに載った記録をもとにしています。委員会での審査の状況は、反映が遅れることがあります。
        </p>
      )}
    </div>
  );
}
