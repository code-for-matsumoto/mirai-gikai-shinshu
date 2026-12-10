import type { RosterContent } from "../types/roster-content.ts";
import type {
  CommitteeKind,
  CommitteeRole,
  FactionKind,
} from "../types/roster-values.ts";

/** DB から読んだ、版ごとの行（並びは sort_order の順）。 */
export type RosterRows = {
  snapshot: {
    factionAsOf: string;
    termStartOn: string | null;
    termEndOn: string | null;
  };
  districts: { id: number; slug: string; name: string; seats: number }[];
  factions: {
    id: number;
    name: string;
    shortName: string | null;
    kind: FactionKind;
    listedCount: number;
  }[];
  members: {
    id: number;
    identityKey: string;
    slug: string;
    familyName: string;
    givenName: string | null;
    familyNameKana: string;
    givenNameKana: string | null;
    districtId: number;
    factionId: number | null;
    factionRole: string | null;
    profileUrl: string | null;
  }[];
  committees: {
    id: number;
    name: string;
    kind: CommitteeKind;
    seats: number;
    vacancies: number;
  }[];
  seats: { committeeId: number; memberId: number; role: CommitteeRole }[];
};

/** DB の行を、版の中身の形（取り込みで組み立てるものと同じ形）にする。 */
export function toRosterContent(rows: RosterRows): RosterContent {
  const districtSlug = new Map(rows.districts.map((row) => [row.id, row.slug]));
  const factionName = new Map(rows.factions.map((row) => [row.id, row.name]));
  const identityKey = new Map(
    rows.members.map((row) => [row.id, row.identityKey])
  );
  return {
    factionAsOf: rows.snapshot.factionAsOf,
    termStartOn: rows.snapshot.termStartOn,
    termEndOn: rows.snapshot.termEndOn,
    factions: rows.factions.map((row) => ({
      name: row.name,
      shortName: row.shortName,
      kind: row.kind,
      listedCount: row.listedCount,
    })),
    districts: rows.districts.map((row) => ({
      slug: row.slug,
      name: row.name,
      seats: row.seats,
    })),
    members: rows.members.map((row) => ({
      identityKey: row.identityKey,
      slug: row.slug,
      familyName: row.familyName,
      givenName: row.givenName,
      familyNameKana: row.familyNameKana,
      givenNameKana: row.givenNameKana,
      districtSlug: districtSlug.get(row.districtId) ?? "",
      factionName:
        row.factionId === null
          ? null
          : (factionName.get(row.factionId) ?? null),
      factionRole: row.factionRole,
      profileUrl: row.profileUrl,
    })),
    committees: rows.committees.map((committee) => ({
      name: committee.name,
      kind: committee.kind,
      seats: committee.seats,
      vacancies: committee.vacancies,
      members: rows.seats
        .filter((seat) => seat.committeeId === committee.id)
        .map((seat) => ({
          identityKey: identityKey.get(seat.memberId) ?? "",
          role: seat.role,
        })),
    })),
  };
}
