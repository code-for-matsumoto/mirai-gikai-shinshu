import type {
  RosterCommittee,
  RosterContent,
  RosterFaction,
  RosterMember,
} from "#src/features/roster/shared/types/roster-content.ts";
import type { CommitteeKind } from "#src/features/roster/shared/types/roster-values.ts";
import {
  assignMemberSlugs,
  memberIdentityKey,
  nameKey,
} from "#src/features/roster/shared/utils/member-slug.ts";
import type {
  CommitteeRosterPage,
  DistrictRosterPage,
  FactionRosterPage,
} from "../types/roster-pages.ts";
import { joinPersonName } from "./roster-text.ts";

/** 無所属の議員の欄の名前（党派別議員名簿の表の見出し）。 */
const INDEPENDENT = "無所属";

/** 委員会の名前から種別を決める。 */
export function classifyCommittee(name: string): CommitteeKind {
  if (name === "議会運営委員会") {
    return "steering";
  }
  return name.endsWith("特別委員会") ? "special" : "standing";
}

export type BuiltRoster = {
  content: RosterContent;
  /** 名簿どうしの食い違いなど、管理者に確かめてほしいこと。 */
  warnings: string[];
};

/**
 * 3つの名簿のページを読んだ結果から、名簿の版の中身を組み立てる。
 * - 議員（氏名・ふりがな・選挙区）は選挙区別議員名簿から
 * - 会派の所属・役職・人数は党派別議員名簿から（時点が書いてあるため）
 * - 委員会の所属・役職は委員会別議員名簿から
 * 名簿どうしは更新の日が違うので、食い違いがあっても止めず、warnings に残して
 * 管理者が公開の前に確かめる。氏名で議員を見つけられなかった行は使わない。
 * known は前の版までの議員（slug を引き継ぐため）。
 */
export function buildRosterContent(
  pages: {
    faction: FactionRosterPage;
    district: DistrictRosterPage;
    committee: CommitteeRosterPage;
  },
  known: { identityKey: string; slug: string }[]
): BuiltRoster {
  const warnings: string[] = [];
  const shortNameByName = new Map(
    pages.district.factionShortNames.map((entry) => [
      entry.name,
      entry.shortName,
    ])
  );
  const nameByShortName = new Map(
    pages.district.factionShortNames.map((entry) => [
      entry.shortName,
      entry.name,
    ])
  );

  const factions: RosterFaction[] = pages.faction.factions.map((faction) => {
    if (faction.listedCount !== faction.members.length) {
      warnings.push(
        `党派別議員名簿の「${faction.name}」は${faction.listedCount}人と書かれているが、表には${faction.members.length}人が載っている。`
      );
    }
    return {
      name: faction.name,
      shortName: shortNameByName.get(faction.name) ?? null,
      kind: faction.name === INDEPENDENT ? "independent" : "faction",
      listedCount: faction.listedCount,
    };
  });

  // 選挙区別議員名簿の議員。同じ氏名が2人いたら、ほかの名簿の氏名から見分けられない。
  const unassigned: Omit<RosterMember, "slug">[] = [];
  const districtMemberCount = new Map<string, number>();
  for (const district of pages.district.districts) {
    for (const member of district.members) {
      const key = nameKey(joinPersonName(member.familyName, member.givenName));
      districtMemberCount.set(key, (districtMemberCount.get(key) ?? 0) + 1);
      unassigned.push({
        identityKey: memberIdentityKey(member),
        familyName: member.familyName,
        givenName: member.givenName,
        familyNameKana: member.familyNameKana,
        givenNameKana: member.givenNameKana,
        districtSlug: district.slug,
        factionName: null,
        factionRole: null,
        profileUrl: member.profileUrl,
      });
    }
    if (district.members.length !== district.seats) {
      warnings.push(
        `選挙区「${district.name}」は定数${district.seats}に対し、${district.members.length}人が載っている（欠員の可能性）。`
      );
    }
  }
  const memberByName = new Map<string, Omit<RosterMember, "slug">>();
  const ambiguous = new Set<string>();
  for (const member of unassigned) {
    const label = joinPersonName(member.familyName, member.givenName);
    const key = nameKey(label);
    if ((districtMemberCount.get(key) ?? 0) === 1) {
      memberByName.set(key, member);
    } else if (!ambiguous.has(key)) {
      ambiguous.add(key);
      warnings.push(
        `選挙区別議員名簿に、同じ氏名「${label}」が2人以上いる。会派と委員会の所属を結びつけられない。`
      );
    }
  }

  // 会派の所属と役職。
  const factionOfMember = new Map<string, string>();
  for (const faction of pages.faction.factions) {
    for (const entry of faction.members) {
      const member = memberByName.get(nameKey(entry.name));
      if (!member) {
        warnings.push(
          `党派別議員名簿の「${entry.name}」（${faction.name}）が、選挙区別議員名簿に見つからない。`
        );
        continue;
      }
      if (factionOfMember.has(member.identityKey)) {
        warnings.push(
          `「${entry.name}」が、党派別議員名簿の2つ以上の会派に載っている。最初の会派にした。`
        );
        continue;
      }
      factionOfMember.set(member.identityKey, faction.name);
      member.factionName = faction.name;
      member.factionRole = entry.role;
    }
  }
  for (const member of unassigned) {
    const label = joinPersonName(member.familyName, member.givenName);
    if (!member.factionName) {
      warnings.push(`「${label}」の会派が、党派別議員名簿に見つからない。`);
      continue;
    }
    // 選挙区別議員名簿の所属党派の欄（略称）と食い違っていないか。
    const listed = pages.district.districts
      .flatMap((district) => district.members)
      .find((entry) => memberIdentityKey(entry) === member.identityKey);
    const listedName = listed?.factionShortName
      ? (nameByShortName.get(listed.factionShortName) ?? null)
      : null;
    if (listed?.factionShortName && listedName !== member.factionName) {
      warnings.push(
        `「${label}」の会派が、党派別議員名簿（${member.factionName}）と選挙区別議員名簿（${listed.factionShortName}）で違う。党派別議員名簿のほうを使った。`
      );
    }
  }

  // 委員会。
  const committees: RosterCommittee[] = pages.committee.committees.map(
    (committee) => {
      const seats: RosterCommittee["members"] = [];
      for (const entry of committee.members) {
        const member = memberByName.get(nameKey(entry.name));
        if (!member) {
          warnings.push(
            `委員会別議員名簿の「${entry.name}」（${committee.name}）が、選挙区別議員名簿に見つからない。`
          );
          continue;
        }
        if (seats.some((seat) => seat.identityKey === member.identityKey)) {
          warnings.push(
            `「${entry.name}」が、${committee.name}の名簿に2回載っている。`
          );
          continue;
        }
        seats.push({ identityKey: member.identityKey, role: entry.role });
      }
      if (committee.members.length + committee.vacancies !== committee.seats) {
        warnings.push(
          `${committee.name}は定数${committee.seats}に対し、委員${committee.members.length}人・欠員${committee.vacancies}と書かれている。`
        );
      }
      return {
        name: committee.name,
        kind: classifyCommittee(committee.name),
        seats: committee.seats,
        vacancies: committee.vacancies,
        members: seats,
      };
    }
  );

  return {
    content: {
      factionAsOf: pages.faction.asOf,
      termStartOn: pages.district.term?.startOn ?? null,
      termEndOn: pages.district.term?.endOn ?? null,
      factions,
      districts: pages.district.districts.map(({ slug, name, seats }) => ({
        slug,
        name,
        seats,
      })),
      members: assignMemberSlugs(unassigned, known),
      committees,
    },
    warnings,
  };
}
