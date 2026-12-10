import {
  createDraftRosterSnapshot,
  deleteRosterSnapshot,
  findKnownMemberSlugs,
  findRosterSnapshots,
  touchRosterSnapshot,
} from "#src/features/roster/server/repositories/roster-repository.ts";
import type { RosterSources } from "#src/features/roster/shared/types/roster-content.ts";
import {
  decideRosterSnapshot,
  type RosterSnapshotDecision,
} from "#src/features/roster/shared/utils/decide-roster-snapshot.ts";
import { hashRosterContent } from "#src/features/roster/shared/utils/roster-content-hash.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  CommitteeRosterPage,
  DistrictRosterPage,
  FactionRosterPage,
  RosterIndexPage,
} from "../../shared/types/roster-pages.ts";
import { buildRosterContent } from "../../shared/utils/build-roster-content.ts";
import { parseCommitteeRosterPage } from "../../shared/utils/parse-committee-roster-page.ts";
import { parseDistrictRosterPage } from "../../shared/utils/parse-district-roster-page.ts";
import { parseFactionRosterPage } from "../../shared/utils/parse-faction-roster-page.ts";
import { parseRosterIndexPage } from "../../shared/utils/parse-roster-index-page.ts";
import { type ImportDeps, readPage } from "./assembly-site-import.ts";

/**
 * 名簿（議員の紹介）のページを1ページずつ読む。取得・記録・読めなかったときの扱いは、
 * 議案の取得と同じ readPage に任せる。名簿のページは DB に書かず、読んだ結果を返す
 * （3つの名簿をそろえてから、版を作る）。
 */

/** 「議員の紹介」のページを読み、3つの名簿のページの URL を返す。 */
export async function readRosterIndexPage(
  deps: ImportDeps,
  input: { url: string }
): Promise<RosterIndexPage | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "roster_index" },
    async (html) => {
      const page = parseRosterIndexPage(html, input.url);
      return page.ok ? { ok: true, value: page.value } : page;
    }
  );
}

/** 党派別議員名簿を読む。 */
export async function readFactionRosterPage(
  deps: ImportDeps,
  input: { url: string }
): Promise<FactionRosterPage | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "faction_roster" },
    async (html) => {
      const page = parseFactionRosterPage(html);
      if (!page.ok) {
        return page;
      }
      return {
        ok: true,
        value: page.value,
        summary: {
          asOf: page.value.asOf,
          factions: page.value.factions.length,
          members: page.value.factions.reduce(
            (sum, faction) => sum + faction.members.length,
            0
          ),
        },
      };
    }
  );
}

/** 選挙区別議員名簿を読む（連絡先の列は読み取りの段階で捨てる）。 */
export async function readDistrictRosterPage(
  deps: ImportDeps,
  input: { url: string }
): Promise<DistrictRosterPage | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "district_roster" },
    async (html) => {
      const page = parseDistrictRosterPage(html, input.url);
      if (!page.ok) {
        return page;
      }
      return {
        ok: true,
        value: page.value,
        summary: {
          districts: page.value.districts.length,
          members: page.value.districts.reduce(
            (sum, district) => sum + district.members.length,
            0
          ),
        },
      };
    }
  );
}

/** 委員会別議員名簿を読む。 */
export async function readCommitteeRosterPage(
  deps: ImportDeps,
  input: { url: string }
): Promise<CommitteeRosterPage | null> {
  return readPage(
    deps,
    { url: input.url, pageKind: "committee_roster" },
    async (html) => {
      const page = parseCommitteeRosterPage(html);
      if (!page.ok) {
        return page;
      }
      return {
        ok: true,
        value: page.value,
        summary: { committees: page.value.committees.length },
      };
    }
  );
}

export type RosterSaveResult = {
  action: RosterSnapshotDecision["action"];
  /** 作った下書き、または同じ内容だった版。 */
  snapshotId: number | null;
  warnings: number;
};

/**
 * 3つの名簿から版の中身を組み立て、いまの版と比べて、必要なら下書きの版を作る。
 * 公開している版は書き換えない（同じ内容なら「確かめた日時」だけを記録する）。
 */
export async function saveRosterImport(
  db: Database,
  input: {
    pages: {
      faction: FactionRosterPage;
      district: DistrictRosterPage;
      committee: CommitteeRosterPage;
    };
    sources: Omit<RosterSources, "districtUpdatedOn" | "committeeUpdatedOn">;
  }
): Promise<RosterSaveResult> {
  const { content, warnings } = buildRosterContent(
    input.pages,
    await findKnownMemberSlugs(db)
  );
  const contentHash = await hashRosterContent(content);
  const decision = decideRosterSnapshot(
    contentHash,
    await findRosterSnapshots(db)
  );
  if (decision.staleDraftId !== null) {
    await deleteRosterSnapshot(db, decision.staleDraftId);
  }
  if (decision.action !== "create") {
    if (decision.action !== "discarded_before") {
      await touchRosterSnapshot(db, decision.snapshotId);
    }
    return {
      action: decision.action,
      snapshotId: decision.snapshotId,
      warnings: warnings.length,
    };
  }
  const created = await createDraftRosterSnapshot(db, {
    content,
    warnings,
    contentHash,
    sources: {
      ...input.sources,
      districtUpdatedOn: input.pages.district.updatedOn,
      committeeUpdatedOn: input.pages.committee.updatedOn,
    },
  });
  return {
    action: "create",
    snapshotId: created.id,
    warnings: warnings.length,
  };
}
