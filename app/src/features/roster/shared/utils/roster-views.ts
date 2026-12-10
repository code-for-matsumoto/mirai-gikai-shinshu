import type { RosterContent, RosterMember } from "../types/roster-content.ts";
import type {
  CommitteeKind,
  CommitteeRole,
  FactionKind,
} from "../types/roster-values.ts";
import { COMMITTEE_KINDS } from "../types/roster-values.ts";
import {
  COMMITTEE_KIND_LABELS,
  COMMITTEE_ROLE_LABELS,
  formatMemberName,
  formatMemberKana,
} from "./roster-labels.ts";

/**
 * 公開ページに出す形。名簿の事実（所属・役職）だけを並べ、
 * 議員を評価したり順位をつけたりする値は作らない。
 * 議員の並びは、ふりがなの五十音順（会派の中の役職の順にはしない）。
 */

export type MemberLink = {
  slug: string;
  name: string;
  kana: string;
};

function toLink(member: RosterMember): MemberLink {
  return {
    slug: member.slug,
    name: formatMemberName(member),
    kana: formatMemberKana(member),
  };
}

function byKana(a: RosterMember, b: RosterMember): number {
  return formatMemberKana(a).localeCompare(formatMemberKana(b), "ja");
}

export type FactionView = {
  name: string;
  shortName: string | null;
  kind: FactionKind;
  listedCount: number;
  members: (MemberLink & { role: string | null; districtName: string })[];
};

/** 会派の一覧（党派別議員名簿の順）。 */
export function toFactionViews(content: RosterContent): FactionView[] {
  const districtName = new Map(
    content.districts.map((district) => [district.slug, district.name])
  );
  return content.factions.map((faction) => ({
    name: faction.name,
    shortName: faction.shortName,
    kind: faction.kind,
    listedCount: faction.listedCount,
    members: content.members
      .filter((member) => member.factionName === faction.name)
      .sort(byKana)
      .map((member) => ({
        ...toLink(member),
        role: member.factionRole,
        districtName: districtName.get(member.districtSlug) ?? "",
      })),
  }));
}

export type DistrictView = {
  slug: string;
  name: string;
  seats: number;
  members: (MemberLink & { factionLabel: string | null })[];
};

/** 選挙区ごとの議員の一覧（選挙区別議員名簿の順）。 */
export function toDistrictViews(content: RosterContent): DistrictView[] {
  return content.districts.map((district) => ({
    slug: district.slug,
    name: district.name,
    seats: district.seats,
    members: content.members
      .filter((member) => member.districtSlug === district.slug)
      .map((member) => ({
        ...toLink(member),
        factionLabel: member.factionName,
      })),
  }));
}

export type CommitteeView = {
  name: string;
  seats: number;
  vacancies: number;
  chair: MemberLink[];
  viceChair: MemberLink[];
  members: MemberLink[];
};

export type CommitteeGroup = {
  kind: CommitteeKind;
  label: string;
  committees: CommitteeView[];
};

/** 委員会の一覧（種別ごと。常任委員会・議会運営委員会・特別委員会の順）。 */
export function toCommitteeGroups(content: RosterContent): CommitteeGroup[] {
  const memberByKey = new Map(
    content.members.map((member) => [member.identityKey, member])
  );
  const linksWith = (
    seats: RosterContent["committees"][number]["members"],
    role: CommitteeRole
  ) =>
    seats
      .filter((seat) => seat.role === role)
      .map((seat) => memberByKey.get(seat.identityKey))
      .filter((member): member is RosterMember => member !== undefined)
      .map(toLink);
  return COMMITTEE_KINDS.map((kind) => ({
    kind,
    label: COMMITTEE_KIND_LABELS[kind],
    committees: content.committees
      .filter((committee) => committee.kind === kind)
      .map((committee) => ({
        name: committee.name,
        seats: committee.seats,
        vacancies: committee.vacancies,
        chair: linksWith(committee.members, "chair"),
        viceChair: linksWith(committee.members, "vice_chair"),
        members: linksWith(committee.members, "member"),
      })),
  })).filter((group) => group.committees.length > 0);
}

export type MemberDetailView = MemberLink & {
  district: { slug: string; name: string };
  faction: {
    name: string;
    shortName: string | null;
    role: string | null;
  } | null;
  committees: { name: string; kindLabel: string; roleLabel: string }[];
  profileUrl: string | null;
};

/** 議員のページ。その版にいなければ null。 */
export function toMemberDetailView(
  content: RosterContent,
  slug: string
): MemberDetailView | null {
  const member = content.members.find((candidate) => candidate.slug === slug);
  if (!member) {
    return null;
  }
  const district = content.districts.find(
    (candidate) => candidate.slug === member.districtSlug
  );
  const faction = content.factions.find(
    (candidate) => candidate.name === member.factionName
  );
  return {
    ...toLink(member),
    district: {
      slug: member.districtSlug,
      name: district?.name ?? "",
    },
    faction: faction
      ? {
          name: faction.name,
          shortName: faction.shortName,
          role: member.factionRole,
        }
      : null,
    committees: content.committees.flatMap((committee) =>
      committee.members
        .filter((seat) => seat.identityKey === member.identityKey)
        .map((seat) => ({
          name: committee.name,
          kindLabel: COMMITTEE_KIND_LABELS[committee.kind],
          roleLabel: COMMITTEE_ROLE_LABELS[seat.role],
        }))
    ),
    profileUrl: member.profileUrl,
  };
}

export type FactionHistoryEntry = {
  /** この会派に所属していたと名簿で確かめられた、最初と最後の時点。 */
  firstAsOf: string;
  lastAsOf: string;
  factionName: string | null;
};

/**
 * 公開した版ごとの会派の所属を、続いて同じ会派だったところをまとめて並べる（時点の古い順）。
 * 名簿は時点ごとの記録なので、所属が変わった正確な日は分からない。
 */
export function toFactionHistory(
  entries: { factionAsOf: string; factionName: string | null }[]
): FactionHistoryEntry[] {
  const history: FactionHistoryEntry[] = [];
  for (const entry of [...entries].sort((a, b) =>
    a.factionAsOf.localeCompare(b.factionAsOf)
  )) {
    const last = history.at(-1);
    if (last && last.factionName === entry.factionName) {
      last.lastAsOf = entry.factionAsOf;
    } else {
      history.push({
        firstAsOf: entry.factionAsOf,
        lastAsOf: entry.factionAsOf,
        factionName: entry.factionName,
      });
    }
  }
  return history;
}
