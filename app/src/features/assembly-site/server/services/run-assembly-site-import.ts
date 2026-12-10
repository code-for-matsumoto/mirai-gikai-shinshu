import type { SessionTerm } from "../../shared/types/assembly-site-pages.ts";
import { toJapanDate } from "../../shared/utils/select-target-sessions.ts";
import {
  MAX_PAGES_PER_RUN,
  MAX_PETITION_PAGES_PER_RUN,
  SESSION_LIST_URL,
} from "../assembly-site-settings.ts";
import {
  type ImportDeps,
  readBillListPage,
  readPetitionListPage,
  readSchedulePage,
  readSessionList,
  readSessionPage,
} from "./assembly-site-import.ts";

/**
 * 取り込みの1回分の進め方を、Workflow から切り離したもの。
 * step は1ページの取得を1つの単位として実行し（Workflow では step.do）、
 * pause はページの間をあける（Workflow では step.sleep）。
 * テストでは、どちらもすぐに実行するものを渡す。
 */
export type ImportRunner = {
  step: <T>(name: string, run: () => Promise<T>) => Promise<T>;
  pause: (name: string) => Promise<void>;
};

export type ImportRunOptions = {
  /** 見に行く会期。省略すると、開会中と閉会直後の会期を選ぶ。 */
  terms?: SessionTerm[];
  /** 対象の判断に使う日付。省略すると、一覧を読んだ時点の日本時間の日付。 */
  today?: string;
  maxPages?: number;
  /** 請願・陳情の一覧のページの上限（議案の maxPages とは別に数える）。 */
  maxPetitionPages?: number;
  sessionListUrl?: string;
};

export type ImportRunResult = {
  /** 取得したページの数（失敗したものを含む。請願・陳情の一覧は含まない）。 */
  pages: number;
  /** 取得した請願・陳情の一覧のページの数（失敗したものを含む）。 */
  petitionPages: number;
  /** 見に行った会期のページの URL。 */
  sessions: string[];
  /** ページ数の上限に達して、取得しなかった URL。 */
  skipped: string[];
};

/**
 * 定例会等の一覧 → 会期のページ → 会期日程・議案の一覧・請願・陳情の一覧、の順に
 * リンクを辿って取り込む。1回に取得するページは maxPages まで（請願・陳情の一覧は
 * 別に maxPetitionPages まで）。ページの間は pause であける。
 * 読めなかったページは記録に残し、辿れるところまで続ける。
 */
export async function runAssemblySiteImport(
  deps: ImportDeps,
  runner: ImportRunner,
  options: ImportRunOptions = {}
): Promise<ImportRunResult> {
  const maxPages = options.maxPages ?? MAX_PAGES_PER_RUN;
  const maxPetitionPages =
    options.maxPetitionPages ?? MAX_PETITION_PAGES_PER_RUN;
  const result: ImportRunResult = {
    pages: 0,
    petitionPages: 0,
    sessions: [],
    skipped: [],
  };

  const fetchNext = async <T>(
    name: string,
    url: string,
    read: () => Promise<T>,
    budget: "bills" | "petitions" = "bills"
  ): Promise<T | null> => {
    const used = budget === "bills" ? result.pages : result.petitionPages;
    if (used >= (budget === "bills" ? maxPages : maxPetitionPages)) {
      result.skipped.push(url);
      return null;
    }
    const fetched = result.pages + result.petitionPages;
    if (fetched > 0) {
      await runner.pause(`間をあける（${fetched}）`);
    }
    if (budget === "bills") {
      result.pages += 1;
    } else {
      result.petitionPages += 1;
    }
    return runner.step(`${name}: ${url}`, read);
  };

  const listUrl = options.sessionListUrl ?? SESSION_LIST_URL;
  const targets = await fetchNext("定例会等の一覧を読む", listUrl, () =>
    readSessionList(deps, {
      url: listUrl,
      today: options.today ?? toJapanDate(new Date()),
      terms: options.terms,
    })
  );
  // 古い会期から読む。新しい会期の一覧に載る、前の会期の議案（継続審査）を、
  // その会期を作ったあとで取り込めるようにするため。
  for (const target of [...(targets ?? [])].reverse()) {
    const links = await fetchNext("会期のページを読む", target.url, () =>
      readSessionPage(deps, { url: target.url })
    );
    if (!links) {
      continue;
    }
    result.sessions.push(target.url);
    const { sessionId } = links;
    if (links.schedulePageUrl) {
      const url = links.schedulePageUrl;
      await fetchNext("会期日程を読む", url, () =>
        readSchedulePage(deps, { url, sessionId })
      );
    }
    for (const { url } of links.billListPages) {
      await fetchNext("議案の一覧を読む", url, () =>
        readBillListPage(deps, { url, sessionId })
      );
    }
    if (links.petitionListPageUrl) {
      const url = links.petitionListPageUrl;
      await fetchNext(
        "請願・陳情の一覧を読む",
        url,
        () => readPetitionListPage(deps, { url, sessionId }),
        "petitions"
      );
    }
  }
  return result;
}
