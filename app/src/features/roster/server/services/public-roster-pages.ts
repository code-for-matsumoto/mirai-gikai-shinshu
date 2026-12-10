import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import type { Database } from "#src/lib/database.ts";
import type { RosterContent } from "../../shared/types/roster-content.ts";
import {
  findCurrentPublishedRosterSnapshot,
  findPublishedFactionHistory,
  loadRosterContent,
  type RosterSnapshot,
} from "../repositories/roster-repository.ts";

/** 公開ページに出す、名簿の時点と出典。日付は `YYYY-MM-DD`。 */
export type RosterSourceView = {
  factionAsOf: string;
  districtUpdatedOn: string | null;
  committeeUpdatedOn: string | null;
  termStartOn: string | null;
  termEndOn: string | null;
  factionSourceUrl: string;
  districtSourceUrl: string;
  committeeSourceUrl: string;
  /** 県議会サイトの名簿が、この内容のままだと最後に確かめた日（日本時間）。 */
  lastConfirmedOn: string | null;
};

export function toRosterSourceView(snapshot: RosterSnapshot): RosterSourceView {
  return {
    factionAsOf: snapshot.factionAsOf,
    districtUpdatedOn: snapshot.districtUpdatedOn,
    committeeUpdatedOn: snapshot.committeeUpdatedOn,
    termStartOn: snapshot.termStartOn,
    termEndOn: snapshot.termEndOn,
    factionSourceUrl: snapshot.factionSourceUrl,
    districtSourceUrl: snapshot.districtSourceUrl,
    committeeSourceUrl: snapshot.committeeSourceUrl,
    lastConfirmedOn: isoTimestampToJapanDate(snapshot.lastConfirmedAt),
  };
}

/** いま公開している名簿。まだ公開していなければ null。 */
export async function loadPublishedRoster(
  db: Database
): Promise<{ content: RosterContent; sources: RosterSourceView } | null> {
  const snapshot = await findCurrentPublishedRosterSnapshot(db);
  if (!snapshot) {
    return null;
  }
  return {
    content: await loadRosterContent(db, snapshot),
    sources: toRosterSourceView(snapshot),
  };
}

/** 公開した版での、その議員の会派の所属（議員のページの「会派の所属の移り変わり」）。 */
export async function loadPublishedFactionHistory(
  db: Database,
  slug: string
): Promise<{ factionAsOf: string; factionName: string | null }[]> {
  const rows = await findPublishedFactionHistory(db, slug);
  return rows.map(({ factionAsOf, factionName }) => ({
    factionAsOf,
    factionName,
  }));
}
