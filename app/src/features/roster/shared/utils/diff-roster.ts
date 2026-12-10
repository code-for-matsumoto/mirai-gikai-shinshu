import { formatJapaneseDate } from "#src/features/assembly-sessions/shared/utils/japanese-date.ts";
import type { RosterContent, RosterMember } from "../types/roster-content.ts";
import { COMMITTEE_ROLE_LABELS, formatMemberName } from "./roster-labels.ts";

/** 管理画面で見せる、版どうしの違い（見出しごとの文の並び）。 */
export type RosterDiffSection = {
  title: string;
  lines: string[];
};

function memberLabel(
  member: RosterMember,
  districtName: Map<string, string>
): string {
  return `${formatMemberName(member)}（${districtName.get(member.districtSlug) ?? member.districtSlug}）`;
}

function show(value: string | null): string {
  return value ?? "なし";
}

/**
 * いま公開している版（before）と、下書きの版（after）の違い。
 * before がなければ（まだ何も公開していなければ）、after の件数だけを並べる。
 */
export function diffRoster(
  before: RosterContent | null,
  after: RosterContent
): RosterDiffSection[] {
  if (!before) {
    return [
      {
        title: "はじめての公開",
        lines: [
          `会派${after.factions.length}（無所属を含む）・選挙区${after.districts.length}・議員${after.members.length}人・委員会${after.committees.length}`,
        ],
      },
    ];
  }
  const sections: RosterDiffSection[] = [];
  const add = (title: string, lines: string[]) => {
    if (lines.length > 0) {
      sections.push({ title, lines });
    }
  };

  const dates: string[] = [];
  if (before.factionAsOf !== after.factionAsOf) {
    dates.push(
      `党派別議員名簿の時点: ${formatJapaneseDate(before.factionAsOf)}現在 → ${formatJapaneseDate(after.factionAsOf)}現在`
    );
  }
  if (
    before.termStartOn !== after.termStartOn ||
    before.termEndOn !== after.termEndOn
  ) {
    dates.push(
      `任期: ${show(before.termStartOn)}〜${show(before.termEndOn)} → ${show(after.termStartOn)}〜${show(after.termEndOn)}`
    );
  }
  add("時点", dates);

  const districtNames = new Map([
    ...before.districts.map((d) => [d.slug, d.name] as const),
    ...after.districts.map((d) => [d.slug, d.name] as const),
  ]);

  // 議員。
  const beforeMembers = new Map(before.members.map((m) => [m.identityKey, m]));
  const afterMembers = new Map(after.members.map((m) => [m.identityKey, m]));
  add(
    "名簿に加わった議員",
    after.members
      .filter((m) => !beforeMembers.has(m.identityKey))
      .map((m) => memberLabel(m, districtNames))
  );
  add(
    "名簿から外れた議員",
    before.members
      .filter((m) => !afterMembers.has(m.identityKey))
      .map((m) => memberLabel(m, districtNames))
  );
  const memberChanges: string[] = [];
  for (const member of after.members) {
    const previous = beforeMembers.get(member.identityKey);
    if (!previous) {
      continue;
    }
    const label = formatMemberName(member);
    if (previous.districtSlug !== member.districtSlug) {
      memberChanges.push(
        `${label}: 選挙区 ${districtNames.get(previous.districtSlug)} → ${districtNames.get(member.districtSlug)}`
      );
    }
    if (previous.factionName !== member.factionName) {
      memberChanges.push(
        `${label}: 会派 ${show(previous.factionName)} → ${show(member.factionName)}`
      );
    }
    if (previous.factionRole !== member.factionRole) {
      memberChanges.push(
        `${label}: 会派の役職 ${show(previous.factionRole)} → ${show(member.factionRole)}`
      );
    }
    if (previous.profileUrl !== member.profileUrl) {
      memberChanges.push(`${label}: 県議会サイトの紹介のページの URL`);
    }
  }
  add("議員の所属などの変更", memberChanges);

  // 会派。
  const beforeFactions = new Map(before.factions.map((f) => [f.name, f]));
  const afterFactions = new Map(after.factions.map((f) => [f.name, f]));
  const factionLines: string[] = [];
  for (const faction of after.factions) {
    const previous = beforeFactions.get(faction.name);
    if (!previous) {
      factionLines.push(
        `新しい会派: ${faction.name}（${faction.listedCount}人）`
      );
      continue;
    }
    if (previous.listedCount !== faction.listedCount) {
      factionLines.push(
        `${faction.name}: ${previous.listedCount}人 → ${faction.listedCount}人`
      );
    }
    if (previous.shortName !== faction.shortName) {
      factionLines.push(
        `${faction.name}: 略称 ${show(previous.shortName)} → ${show(faction.shortName)}`
      );
    }
  }
  for (const faction of before.factions) {
    if (!afterFactions.has(faction.name)) {
      factionLines.push(`なくなった会派: ${faction.name}`);
    }
  }
  add("会派", factionLines);

  // 選挙区。
  const beforeDistricts = new Map(before.districts.map((d) => [d.slug, d]));
  const afterDistricts = new Map(after.districts.map((d) => [d.slug, d]));
  const districtLines: string[] = [];
  for (const district of after.districts) {
    const previous = beforeDistricts.get(district.slug);
    if (!previous) {
      districtLines.push(
        `新しい選挙区: ${district.name}（定数${district.seats}）`
      );
    } else if (
      previous.name !== district.name ||
      previous.seats !== district.seats
    ) {
      districtLines.push(
        `${previous.name}（定数${previous.seats}） → ${district.name}（定数${district.seats}）`
      );
    }
  }
  for (const district of before.districts) {
    if (!afterDistricts.has(district.slug)) {
      districtLines.push(`なくなった選挙区: ${district.name}`);
    }
  }
  add("選挙区", districtLines);

  // 委員会。
  const nameOf = (key: string) => {
    const member = afterMembers.get(key) ?? beforeMembers.get(key);
    return member ? formatMemberName(member) : key;
  };
  const beforeCommittees = new Map(before.committees.map((c) => [c.name, c]));
  const afterCommittees = new Map(after.committees.map((c) => [c.name, c]));
  const committeeLines: string[] = [];
  for (const committee of after.committees) {
    const previous = beforeCommittees.get(committee.name);
    if (!previous) {
      committeeLines.push(`新しい委員会: ${committee.name}`);
      continue;
    }
    if (
      previous.seats !== committee.seats ||
      previous.vacancies !== committee.vacancies
    ) {
      committeeLines.push(
        `${committee.name}: 定数${previous.seats}・欠員${previous.vacancies} → 定数${committee.seats}・欠員${committee.vacancies}`
      );
    }
    const previousRoles = new Map(
      previous.members.map((seat) => [seat.identityKey, seat.role])
    );
    const currentRoles = new Map(
      committee.members.map((seat) => [seat.identityKey, seat.role])
    );
    for (const [key, role] of currentRoles) {
      const previousRole = previousRoles.get(key);
      if (!previousRole) {
        committeeLines.push(
          `${committee.name}: ${nameOf(key)}が加わる（${COMMITTEE_ROLE_LABELS[role]}）`
        );
      } else if (previousRole !== role) {
        committeeLines.push(
          `${committee.name}: ${nameOf(key)} ${COMMITTEE_ROLE_LABELS[previousRole]} → ${COMMITTEE_ROLE_LABELS[role]}`
        );
      }
    }
    for (const key of previousRoles.keys()) {
      if (!currentRoles.has(key)) {
        committeeLines.push(`${committee.name}: ${nameOf(key)}が外れる`);
      }
    }
  }
  for (const committee of before.committees) {
    if (!afterCommittees.has(committee.name)) {
      committeeLines.push(`なくなった委員会: ${committee.name}`);
    }
  }
  add("委員会", committeeLines);

  return sections;
}
