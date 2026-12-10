import type {
  CommitteeKind,
  CommitteeRole,
  FactionKind,
} from "./roster-values.ts";

/**
 * 名簿の版の中身。取り込みで県議会サイトの3つの名簿から組み立て、
 * DB から読んだ版も同じ形にする（版どうしを比べるため）。
 * 議員は identityKey（氏名とふりがな）で見分ける。
 */

export type RosterFaction = {
  name: string;
  shortName: string | null;
  kind: FactionKind;
  listedCount: number;
};

export type RosterDistrict = {
  slug: string;
  name: string;
  seats: number;
};

export type RosterMember = {
  identityKey: string;
  slug: string;
  familyName: string;
  givenName: string | null;
  familyNameKana: string;
  givenNameKana: string | null;
  districtSlug: string;
  factionName: string | null;
  factionRole: string | null;
  profileUrl: string | null;
};

export type RosterCommitteeSeat = {
  identityKey: string;
  role: CommitteeRole;
};

export type RosterCommittee = {
  name: string;
  kind: CommitteeKind;
  seats: number;
  vacancies: number;
  members: RosterCommitteeSeat[];
};

/** 版の中身（並びは県議会サイトの名簿の順）。 */
export type RosterContent = {
  factionAsOf: string;
  termStartOn: string | null;
  termEndOn: string | null;
  factions: RosterFaction[];
  districts: RosterDistrict[];
  members: RosterMember[];
  committees: RosterCommittee[];
};

/** 版の、中身のほかの情報（更新日と出典）。 */
export type RosterSources = {
  districtUpdatedOn: string | null;
  committeeUpdatedOn: string | null;
  factionSourceUrl: string;
  districtSourceUrl: string;
  committeeSourceUrl: string;
};
