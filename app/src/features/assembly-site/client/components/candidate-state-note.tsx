import { CircleAlert, Info } from "lucide-react";
import type { CandidateState } from "../../shared/utils/apply-change-candidates.ts";

const NOTES: Partial<
  Record<CandidateState, { tone: "caution" | "info"; text: string }>
> = {
  stale: {
    tone: "caution",
    text: "議案のいまの値が「変更前」と違います（先に手で直されています）。上書きしないよう、反映できません。いまの値でよければ「反映しない」を、県のページの値にするなら議案の画面で直してください。",
  },
  invalid: {
    tone: "caution",
    text: "このまま反映すると、議決日と結果がそろわないなど、議案の決まりに反します。議案の画面で直してください。",
  },
  already_applied: {
    tone: "info",
    text: "議案はすでにこの値です。反映すると、判断済みになります。",
  },
};

/** 反映できない・反映済みとみなす候補の説明。そのまま反映できる候補には何も出さない。 */
export function CandidateStateNote({ state }: { state: CandidateState }) {
  const note = NOTES[state];
  if (!note) {
    return null;
  }
  return (
    <p
      className={
        note.tone === "caution"
          ? "flex gap-1.5 rounded border border-caution-line bg-caution-surface px-2 py-1 text-sm text-caution"
          : "flex gap-1.5 text-sm text-ink-muted"
      }
    >
      {note.tone === "caution" ? (
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      ) : (
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      )}
      {note.text}
    </p>
  );
}
