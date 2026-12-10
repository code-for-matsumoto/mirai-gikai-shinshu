import { CircleAlert } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { ExternalLink } from "#src/features/admin/client/components/external-link.tsx";
import type { CandidateView } from "../../shared/utils/candidate-groups.ts";
import { CandidateChanges } from "./candidate-changes.tsx";
import { CandidateStateNote } from "./candidate-state-note.tsx";

/** 議案の画面に出す、その議案の判断待ちの変更の候補。 */
export function BillCandidatePanel({
  billId,
  candidate,
}: {
  billId: number;
  candidate: CandidateView;
}) {
  return (
    <section
      aria-labelledby="bill-candidate-heading"
      className="space-y-3 rounded border border-caution-line bg-caution-surface p-4"
    >
      <h2
        id="bill-candidate-heading"
        className="flex items-center gap-2 font-bold text-caution"
      >
        <CircleAlert aria-hidden="true" className="size-5" />
        県議会サイトの内容が変わっています（判断待ち）
      </h2>
      <CandidateChanges changes={candidate.changes} />
      <CandidateStateNote state={candidate.state} />
      <p className="text-sm">
        <ExternalLink href={candidate.sourceUrl}>
          出典（県議会のページ）
        </ExternalLink>
      </p>
      <div className="flex flex-wrap gap-2">
        <ActionForm
          action="/admin/bills/[id]?applyCandidate"
          params={{ id: String(billId) }}
          label="反映"
          fields={["candidateId"]}
        >
          <input type="hidden" name="candidateId" value={candidate.id} />
          <SubmitButton variant="primary">反映する</SubmitButton>
        </ActionForm>
        <ActionForm
          action="/admin/bills/[id]?dismissCandidate"
          params={{ id: String(billId) }}
          label="反映しない"
          fields={["candidateId"]}
          confirm={{
            title: "この候補を「反映しない」にしますか",
            body: [
              "議案は書き換えません。県議会サイトの内容と違うまま残ります。",
              "同じ違いは、次の取り込みから候補に出なくなります。",
              "まちがえたときは、「変更の候補」の画面の下にある「反映しないとした候補」から取り消せます。",
            ],
            confirmLabel: "反映しない",
            tone: "danger",
          }}
        >
          <input type="hidden" name="candidateId" value={candidate.id} />
          <SubmitButton variant="danger">反映しない</SubmitButton>
        </ActionForm>
      </div>
    </section>
  );
}
