import { Link2, Link2Off } from "lucide-react";
import {
  ActionForm,
  SubmitButton,
} from "#src/features/admin/client/components/action-form.tsx";
import { SelectField } from "#src/features/admin/client/components/fields.tsx";
import { SPEAKER_LINK_LABELS } from "../../shared/utils/question-notice-labels.ts";

type RosterMemberOption = { slug: string; name: string; kana: string };

export type ReviewSpeakerView = {
  speakerKey: string;
  speakerName: string;
  speakerKana: string;
  factionLabel: string | null;
  memberLink: "pending" | "manual" | "unlinked";
  memberSlug: string | null;
  suggestions: RosterMemberOption[];
};

function memberLabel(member: RosterMemberOption): string {
  return `${member.name}（${member.kana}）`;
}

/**
 * 名簿の氏名と一致しなかった発言者の1人。名簿の議員を選んで結びつけるか、
 * 「結びつけない」を選ぶ。氏名かふりがなが同じ議員を、選択肢の先に出す（自動では結びつけない）。
 */
function ReviewSpeakerForms({
  index,
  snapshotId,
  sessionId,
  speaker,
  rosterMembers,
}: {
  index: number;
  snapshotId: number;
  sessionId: number;
  speaker: ReviewSpeakerView;
  rosterMembers: RosterMemberOption[];
}) {
  const suggested = new Set(speaker.suggestions.map((member) => member.slug));
  const options = [
    ...speaker.suggestions.map((member) => ({
      value: member.slug,
      label: `${memberLabel(member)}（候補）`,
    })),
    ...rosterMembers
      .filter((member) => !suggested.has(member.slug))
      .map((member) => ({ value: member.slug, label: memberLabel(member) })),
  ];
  const chosen = rosterMembers.find(
    (member) => member.slug === speaker.memberSlug
  );
  return (
    <li className="space-y-3 p-3">
      <div className="space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-bold">{speaker.speakerName}</span>
          <span className="text-sm text-ink-muted">{speaker.speakerKana}</span>
          {speaker.factionLabel && (
            <span className="text-sm text-ink-muted">
              （{speaker.factionLabel}）
            </span>
          )}
        </p>
        <p
          className={
            speaker.memberLink === "pending"
              ? "text-sm font-bold text-caution"
              : "text-sm"
          }
        >
          {SPEAKER_LINK_LABELS[speaker.memberLink]}
          {chosen && `: ${memberLabel(chosen)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ActionForm
          action="/admin/question-notices/[sessionId]?linkSpeaker"
          params={{ sessionId: String(sessionId) }}
          label={`${speaker.speakerName}の結びつけ`}
          fields={["memberSlug"]}
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="snapshotId" value={snapshotId} />
          <input type="hidden" name="speakerKey" value={speaker.speakerKey} />
          <SelectField
            id={`speaker-${index}-member`}
            name="memberSlug"
            label="名簿の議員"
            defaultValue={
              speaker.memberSlug ?? speaker.suggestions[0]?.slug ?? null
            }
            options={options}
            emptyLabel="選んでください"
          />
          <SubmitButton>
            <Link2 aria-hidden="true" className="size-4" />
            この議員に結びつける
          </SubmitButton>
        </ActionForm>
        {speaker.memberLink !== "unlinked" && (
          <ActionForm
            action="/admin/question-notices/[sessionId]?unlinkSpeaker"
            params={{ sessionId: String(sessionId) }}
            label={`${speaker.speakerName}を結びつけない`}
          >
            <input type="hidden" name="snapshotId" value={snapshotId} />
            <input type="hidden" name="speakerKey" value={speaker.speakerKey} />
            <SubmitButton>
              <Link2Off aria-hidden="true" className="size-4" />
              結びつけない
            </SubmitButton>
          </ActionForm>
        )}
      </div>
    </li>
  );
}

/** 名簿の氏名と一致しなかった発言者の一覧（確認待ちが先）。 */
export function SpeakerLinkForms({
  snapshotId,
  sessionId,
  speakers,
  rosterMembers,
}: {
  snapshotId: number;
  sessionId: number;
  speakers: ReviewSpeakerView[];
  rosterMembers: RosterMemberOption[];
}) {
  return (
    <ul className="divide-y divide-line rounded border border-line">
      {speakers.map((speaker, index) => (
        <ReviewSpeakerForms
          key={speaker.speakerKey}
          index={index}
          snapshotId={snapshotId}
          sessionId={sessionId}
          speaker={speaker}
          rosterMembers={rosterMembers}
        />
      ))}
    </ul>
  );
}
