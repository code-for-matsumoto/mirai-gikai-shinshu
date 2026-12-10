import { Link } from "@void/react";
import { ArrowRight, CircleAlert } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import {
  PETITION_CANDIDATE_STATE_NOTES,
  type PetitionCandidateView,
} from "../../shared/utils/petition-candidates.ts";

const DISMISS_CONFIRM = {
  title: "この候補を「反映しない」にしますか",
  body: [
    "請願・陳情は書き換えません。県議会サイトの内容と違うまま残ります。",
    "同じ違いは、次の取り込みから候補に出なくなります。",
  ],
  confirmLabel: "反映しない",
  tone: "danger" as const,
};

/** 候補の、列ごとの「変更前 → 変更後」。いまの値が変更前と違えば、それも出す。 */
function PetitionCandidateChanges({
  changes,
}: {
  changes: PetitionCandidateView["changes"];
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

/** 1件の候補の、反映する・反映しないのボタン。 */
function CandidateActions({
  action,
  params,
  candidateId,
}: {
  action: "/admin/petitions" | "/admin/petitions/[id]";
  params?: Record<string, string>;
  candidateId: number;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm
        action={`${action}?applyCandidates`}
        params={params}
        label="反映"
        fields={["ids"]}
        preserveScroll
      >
        <input type="hidden" name="ids[]" value={candidateId} />
        <SubmitButton variant="primary">反映する</SubmitButton>
      </ActionForm>
      <ActionForm
        action={`${action}?dismissCandidates`}
        params={params}
        label="反映しない"
        fields={["ids"]}
        confirm={DISMISS_CONFIRM}
        preserveScroll
      >
        <input type="hidden" name="ids[]" value={candidateId} />
        <SubmitButton variant="danger">反映しない</SubmitButton>
      </ActionForm>
    </div>
  );
}

function CandidateBody({ candidate }: { candidate: PetitionCandidateView }) {
  const note = PETITION_CANDIDATE_STATE_NOTES[candidate.state];
  return (
    <>
      <PetitionCandidateChanges changes={candidate.changes} />
      {note && (
        <p className="flex gap-1.5 text-sm text-caution">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {note}
        </p>
      )}
      <p className="text-sm">
        <ExternalLink href={candidate.sourceUrl}>
          出典（県議会のページ）
        </ExternalLink>
      </p>
    </>
  );
}

/**
 * 管理画面の請願・陳情の一覧に出す、判断待ちの変更の候補。
 * 公開済みの請願・陳情は、取り込みで書き換えず、ここで1件ずつ（または全部）反映する。
 */
export function PetitionCandidateList({
  candidates,
}: {
  candidates: (PetitionCandidateView & { sessionName: string })[];
}) {
  if (candidates.length === 0) {
    return null;
  }
  return (
    <section
      id="petition-candidates"
      aria-labelledby="petition-candidates-heading"
      className="space-y-3 rounded border border-caution-line bg-caution-surface p-4"
    >
      <h2
        id="petition-candidates-heading"
        className="flex items-center gap-2 font-bold text-caution"
      >
        <CircleAlert aria-hidden="true" className="size-5" />
        県議会サイトの内容が変わった請願・陳情（判断待ち {candidates.length}
        件）
      </h2>
      <p className="text-sm">
        公開済みの請願・陳情は、取り込みで書き換えません。「いまの値 →
        新しい値」と出典を見て、反映するかを決めてください。
      </p>
      <ActionForm
        action="/admin/petitions?applyCandidates"
        label="全部反映"
        fields={["ids"]}
        confirm={{
          title: `表示している候補${candidates.length}件を、全部反映しますか`,
          body: ["「変更前」がいまの値と違う候補は、反映せずに残します。"],
          confirmLabel: "全部反映する",
        }}
      >
        {candidates.map((candidate) => (
          <input
            key={candidate.id}
            type="hidden"
            name="ids[]"
            value={candidate.id}
          />
        ))}
        <SubmitButton variant="primary">
          表示している候補を全部反映（{candidates.length}件）
        </SubmitButton>
      </ActionForm>
      <ul className="divide-y divide-caution-line">
        {candidates.map((candidate) => (
          <li key={candidate.id} className="space-y-2 py-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm text-ink-muted">
                {candidate.sessionName} {candidate.numberLabel}
              </span>
              <Link
                href={`/admin/petitions/${candidate.petitionId}`}
                className="font-bold text-primary underline-offset-4 hover:underline"
              >
                {candidate.title}
              </Link>
            </p>
            <CandidateBody candidate={candidate} />
            <CandidateActions
              action="/admin/petitions"
              candidateId={candidate.id}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 請願・陳情の画面に出す、その請願・陳情の判断待ちの変更の候補。 */
export function PetitionCandidatePanel({
  petitionId,
  candidate,
}: {
  petitionId: number;
  candidate: PetitionCandidateView;
}) {
  return (
    <section
      aria-labelledby="petition-candidate-heading"
      className="space-y-3 rounded border border-caution-line bg-caution-surface p-4"
    >
      <h2
        id="petition-candidate-heading"
        className="flex items-center gap-2 font-bold text-caution"
      >
        <CircleAlert aria-hidden="true" className="size-5" />
        県議会サイトの内容が変わっています（判断待ち）
      </h2>
      <CandidateBody candidate={candidate} />
      <CandidateActions
        action="/admin/petitions/[id]"
        params={{ id: String(petitionId) }}
        candidateId={candidate.id}
      />
    </section>
  );
}
