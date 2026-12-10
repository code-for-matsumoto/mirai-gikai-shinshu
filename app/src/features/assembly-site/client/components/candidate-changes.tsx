import { ArrowRight } from "lucide-react";
import type { CandidateView } from "../../shared/utils/candidate-groups.ts";

/** 候補の、列ごとの「変更前 → 変更後」。いまの値が変更前と違えば、それも出す。 */
export function CandidateChanges({
  changes,
}: {
  changes: CandidateView["changes"];
}) {
  return (
    <dl className="space-y-1 text-sm">
      {changes.map((change) => (
        <div
          key={change.field}
          className="grid gap-x-3 sm:grid-cols-[6rem_1fr]"
        >
          <dt className="text-ink-muted">{change.label}</dt>
          <dd>
            <span className="flex flex-wrap items-center gap-x-2">
              <span>
                <span className="sr-only">変更前: </span>
                <del className="text-ink-muted">{change.from}</del>
              </span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              <span>
                <span className="sr-only">変更後: </span>
                <ins className="font-bold no-underline">{change.to}</ins>
              </span>
            </span>
            {change.current !== null && (
              <span className="block text-caution">
                いまの値: {change.current}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
