import { nameKey } from "#src/features/roster/shared/utils/member-slug.ts";
import type { SpeakerLinkStatus } from "../types/question-notice-values.ts";

/*
 * 発言通告の発言者（県議会のページの氏名とふりがな）を、名簿の議員に結びつける決まり。
 *
 * - 鍵は、氏名とふりがなを正規化した組（名簿の議員の identity_key と同じ作り方）
 * - いま公開している名簿に同じ鍵の議員がいれば、その議員（roster）
 * - いなければ、前に管理者が同じ鍵について決めたこと（議員を選んだ・結びつけない）を使う。
 *   選んだ議員が、いまの名簿にいなければ、決め直してもらう（pending）
 * - どれでもなければ、確認待ち（pending）。黙って捨てたり、似た名前の議員に結びつけたりしない
 */

/** 発言者を見分ける鍵（「丸山寿子|まるやまとしこ」）。 */
export function speakerKey(speakerName: string, speakerKana: string): string {
  return `${nameKey(speakerName)}|${nameKey(speakerKana)}`;
}

export type SpeakerLink = {
  memberSlug: string | null;
  memberLink: SpeakerLinkStatus;
};

/** 管理者が前に決めたこと（議員を選んだ・結びつけない）。 */
export type SpeakerDecision = {
  speakerKey: string;
  memberSlug: string | null;
  memberLink: "manual" | "unlinked";
};

export type RosterMemberForLink = {
  identityKey: string;
  slug: string;
  name: string;
  kana: string;
};

/** 名簿と、前の決めごとから、結びつけ方を決める関数を作る。 */
export function createSpeakerResolver(input: {
  rosterMembers: RosterMemberForLink[];
  decisions: SpeakerDecision[];
}): (key: string) => SpeakerLink {
  const slugByKey = new Map(
    input.rosterMembers.map((member) => [member.identityKey, member.slug])
  );
  const rosterSlugs = new Set(input.rosterMembers.map((member) => member.slug));
  const decisionByKey = new Map(
    input.decisions.map((decision) => [decision.speakerKey, decision])
  );
  return (key) => {
    const slug = slugByKey.get(key);
    if (slug) {
      return { memberSlug: slug, memberLink: "roster" };
    }
    const decision = decisionByKey.get(key);
    if (decision?.memberLink === "unlinked") {
      return { memberSlug: null, memberLink: "unlinked" };
    }
    if (
      decision?.memberLink === "manual" &&
      decision.memberSlug &&
      rosterSlugs.has(decision.memberSlug)
    ) {
      return { memberSlug: decision.memberSlug, memberLink: "manual" };
    }
    return { memberSlug: null, memberLink: "pending" };
  };
}

/**
 * 確認待ちの発言者に、候補として先に出す議員（氏名かふりがなのどちらかが同じ人）。
 * 管理者が選ぶときの手がかりにするだけで、自動では結びつけない。
 */
export function suggestMembers(
  speaker: { speakerName: string; speakerKana: string },
  rosterMembers: RosterMemberForLink[]
): RosterMemberForLink[] {
  const name = nameKey(speaker.speakerName);
  const kana = nameKey(speaker.speakerKana);
  return rosterMembers.filter(
    (member) => nameKey(member.name) === name || nameKey(member.kana) === kana
  );
}
