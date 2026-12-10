import { Link } from "@void/react";
import { Check, X } from "lucide-react";
import { useId } from "react";
import {
  ActionForm,
  FieldError,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import { formatJapanDateTime } from "#src/features/admin/shared/utils/format-date-time.ts";
import { PublishStatusBadge } from "#src/features/bills/client/components/publish-status-badge.tsx";
import { countDismissTargets } from "../../shared/utils/candidate-decision-form.ts";
import type { CandidateGroup } from "../../shared/utils/candidate-groups.ts";
import { CandidateChanges } from "./candidate-changes.tsx";
import { CandidateStateNote } from "./candidate-state-note.tsx";

/**
 * 1つの会期の、判断待ちの変更の候補。会期ごとに1つのフォームで、
 * 「全部反映」「選んだものを反映」「選んだものを反映しない」と、候補ごとのボタンを置く。
 * 「反映しない」は、同じ違いが二度と候補に出なくなるので、確認をはさむ。
 */
export function CandidateGroupForm({
  group,
  now,
}: {
  group: CandidateGroup;
  now: Date;
}) {
  const headingId = useId();
  const total = group.candidates.length;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-lg font-bold">
        {group.sessionName}
        <span className="ml-2 text-base font-normal text-ink-muted">
          判断待ち {total}件
        </span>
      </h2>
      <ActionForm
        action="/admin/changes?decide"
        label={group.sessionName}
        fields={["ids", "op", "sessionId"]}
        resetOnSuccess
        confirm={(data) => {
          const count = countDismissTargets(data);
          if (count === null) {
            return null;
          }
          return {
            title: `${count}件の候補を「反映しない」にしますか`,
            body: [
              "議案は書き換えません。県議会サイトの内容と違うまま残ります。",
              "同じ違いは、次の取り込みから候補に出なくなります。",
              "まちがえたときは、この画面の下の「反映しないとした候補」から取り消せます。",
            ],
            confirmLabel: "反映しない",
            tone: "danger",
          };
        }}
        className="space-y-3"
      >
        <input type="hidden" name="sessionId" value={group.sessionId} />
        <div className="flex flex-wrap items-center gap-2 rounded bg-surface-muted p-3">
          <SubmitButton variant="primary" name="op" value="apply_all">
            <Check aria-hidden="true" className="size-4" />
            この会期の候補を全部反映（{total}件）
          </SubmitButton>
          <SubmitButton name="op" value="apply_selected">
            選んだものを反映
          </SubmitButton>
          <SubmitButton variant="danger" name="op" value="dismiss_selected">
            選んだものを反映しない
          </SubmitButton>
          {group.applicable < total && (
            <p className="w-full text-sm text-ink-muted">
              反映できない候補（{total - group.applicable}
              件）は、全部反映を押しても反映せずに残します。
            </p>
          )}
        </div>
        <FieldError name="ids" />
        <ul className="divide-y divide-line border-y border-line">
          {group.candidates.map((candidate) => {
            const checkboxId = `candidate-${candidate.id}`;
            return (
              <li key={candidate.id} className="space-y-2 py-3">
                <div className="flex items-start gap-3">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    name="ids[]"
                    value={candidate.id}
                    className="mt-1 size-5 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                      <label htmlFor={checkboxId} className="font-bold">
                        <span className="mr-2 whitespace-nowrap">
                          {candidate.billNumber}
                        </span>
                        {candidate.billTitle}
                      </label>
                      <PublishStatusBadge status={candidate.publishStatus} />
                    </div>
                    <CandidateChanges changes={candidate.changes} />
                    <CandidateStateNote state={candidate.state} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <ExternalLink href={candidate.sourceUrl}>
                        出典（県議会のページ）
                      </ExternalLink>
                      <Link
                        href={`/admin/bills/${candidate.billId}`}
                        className="text-primary underline underline-offset-4"
                      >
                        議案を開く
                      </Link>
                      <span className="text-ink-muted">
                        見つけた日時:{" "}
                        {formatJapanDateTime(candidate.detectedAt, now)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <SubmitButton
                        name="op"
                        value={`apply_one:${candidate.id}`}
                      >
                        <Check aria-hidden="true" className="size-4" />
                        反映
                        <span className="sr-only">
                          （{candidate.billNumber}）
                        </span>
                      </SubmitButton>
                      <SubmitButton
                        variant="danger"
                        name="op"
                        value={`dismiss_one:${candidate.id}`}
                      >
                        <X aria-hidden="true" className="size-4" />
                        反映しない
                        <span className="sr-only">
                          （{candidate.billNumber}）
                        </span>
                      </SubmitButton>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </ActionForm>
    </section>
  );
}
