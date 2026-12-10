import {
  MAX_ROSTER_PAGES_PER_RUN,
  ROSTER_INDEX_URL,
} from "../assembly-site-settings.ts";
import type { ImportDeps } from "./assembly-site-import.ts";
import {
  type RosterSaveResult,
  readCommitteeRosterPage,
  readDistrictRosterPage,
  readFactionRosterPage,
  readRosterIndexPage,
  saveRosterImport,
} from "./roster-import.ts";
import type { ImportRunner } from "./run-assembly-site-import.ts";

export type RosterImportOptions = {
  indexUrl?: string;
  maxPages?: number;
};

export type RosterImportRunResult = {
  /** 取得したページの数（失敗したものを含む）。 */
  pages: number;
  /** 版をどうしたか。名簿のどれかを読めなかったときは null（版を作らない）。 */
  saved: RosterSaveResult | null;
  /** ページ数の上限に達して、取得しなかった URL。 */
  skipped: string[];
};

/**
 * 議員の紹介 → 党派別・選挙区別・委員会別の名簿、の順に読み、版を作る。
 * 3つの名簿がそろわなければ（どれかを読めなければ）、版を作らない
 * （一部だけの名簿で下書きを作らないため）。読めなかったページは取得記録に残る。
 */
export async function runRosterImport(
  deps: ImportDeps,
  runner: ImportRunner,
  options: RosterImportOptions = {}
): Promise<RosterImportRunResult> {
  const maxPages = options.maxPages ?? MAX_ROSTER_PAGES_PER_RUN;
  const result: RosterImportRunResult = { pages: 0, saved: null, skipped: [] };

  const fetchNext = async <T>(
    name: string,
    url: string,
    read: () => Promise<T>
  ): Promise<T | null> => {
    if (result.pages >= maxPages) {
      result.skipped.push(url);
      return null;
    }
    if (result.pages > 0) {
      await runner.pause(`間をあける（${result.pages}）`);
    }
    result.pages += 1;
    return runner.step(`${name}: ${url}`, read);
  };

  const indexUrl = options.indexUrl ?? ROSTER_INDEX_URL;
  const links = await fetchNext("議員の紹介を読む", indexUrl, () =>
    readRosterIndexPage(deps, { url: indexUrl })
  );
  if (!links) {
    return result;
  }
  const district = await fetchNext(
    "選挙区別議員名簿を読む",
    links.districtRosterUrl,
    () => readDistrictRosterPage(deps, { url: links.districtRosterUrl })
  );
  const faction = await fetchNext(
    "党派別議員名簿を読む",
    links.factionRosterUrl,
    () => readFactionRosterPage(deps, { url: links.factionRosterUrl })
  );
  const committee = await fetchNext(
    "委員会別議員名簿を読む",
    links.committeeRosterUrl,
    () => readCommitteeRosterPage(deps, { url: links.committeeRosterUrl })
  );
  if (!district || !faction || !committee) {
    return result;
  }
  result.saved = await runner.step("名簿の版を作る", () =>
    saveRosterImport(deps.db, {
      pages: { faction, district, committee },
      sources: {
        factionSourceUrl: links.factionRosterUrl,
        districtSourceUrl: links.districtRosterUrl,
        committeeSourceUrl: links.committeeRosterUrl,
      },
    })
  );
  return result;
}
