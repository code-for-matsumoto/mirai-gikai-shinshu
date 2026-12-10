import { Link } from "@void/react";
import { Undo2 } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import type { CandidateView } from "../../shared/utils/candidate-groups.ts";
import { CandidateChanges } from "./candidate-changes.tsx";

/** 最近「反映しない」とした候補。まちがえたときに取り消せるように並べる。 */
export function DismissedCandidateList({
  candidates,
  now,
}: {
  candidates: (CandidateView & { sessionName: string })[];
  now: Date;
}) {
  if (candidates.length === 0) {
    return (
      <p className="text-sm text-ink-muted">
        反映しないとした候補はありません。
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {candidates.map((candidate) => (
        <li key={candidate.id} className="space-y-2 py-3">
          <p className="text-sm">
            <span className="text-ink-muted">{candidate.sessionName}</span>{" "}
            <Link
              href={`/admin/bills/${candidate.billId}`}
              className="font-bold text-primary underline underline-offset-4"
            >
              {candidate.billNumber} {candidate.billTitle}
            </Link>
          </p>
          <CandidateChanges changes={candidate.changes} />
          <div className="flex flex-wrap items-center gap-3">
            {candidate.resolvedAt && (
              <span className="text-sm text-ink-muted">
                反映しないとした日時:{" "}
                {formatJapanDateTime(candidate.resolvedAt, now)}
              </span>
            )}
            <ActionForm
              action="/admin/changes?restore"
              fields={["id"]}
              label="取り消し"
            >
              <input type="hidden" name="id" value={candidate.id} />
              <SubmitButton>
                <Undo2 aria-hidden="true" className="size-4" />
                取り消す
                <span className="sr-only">（{candidate.billNumber}）</span>
              </SubmitButton>
            </ActionForm>
          </div>
        </li>
      ))}
    </ul>
  );
}
