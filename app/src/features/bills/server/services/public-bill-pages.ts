import {
  type AssemblySession,
  findAssemblySessionByTerm,
  findAssemblySessions,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  formatAssemblySessionSlug,
  parseAssemblySessionSlug,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import {
  type AssemblySessionStatus,
  getAssemblySessionStatus,
  pickFeaturedSession,
} from "#src/features/assembly-sessions/shared/utils/assembly-session-status.ts";
import {
  formatAssemblySessionName,
  formatAssemblySessionNumber,
} from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { countSessionDays } from "#src/features/assembly-sessions/shared/utils/session-period.ts";
import { isoTimestampToJapanDate } from "#src/features/assembly-sessions/shared/utils/japan-today.ts";
import { findPublishedExplanations } from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import {
  buildExplanationPanels,
  type ExplanationPanels,
} from "#src/features/bill-explanations/shared/utils/explanation-panels.ts";
import { findCorrectionsByBillId } from "#src/features/corrections/server/repositories/correction-repository.ts";
import { countPublishedPetitionsBySessionId } from "#src/features/petitions/server/repositories/petition-repository.ts";
import { countPublishedQuestionNotices } from "#src/features/question-notices/server/repositories/question-notice-repository.ts";
import type { Correction } from "#src/features/site-policies/shared/types/policy-document.ts";
import { findThemesForBill } from "#src/features/themes/server/repositories/theme-repository.ts";
import {
  type ThemeLink,
  toThemeLink,
} from "#src/features/themes/shared/types/theme-summary.ts";
import type { Database } from "#src/lib/database.ts";
import {
  BILL_STATUSES,
  type BillStatus,
} from "../../shared/types/bill-status-values.ts";
import type {
  BillKind,
  BillNumberSeries,
  BillResult,
  BillSubmitter,
} from "../../shared/types/bill-values.ts";
import {
  type BillListFacets,
  type BillListFilter,
  countBillFacets,
  filterBillEntries,
} from "../../shared/utils/bill-list-filter.ts";
import { formatBillNumber } from "../../shared/utils/bill-number.ts";
import { formatBillSlug, parseBillSlug } from "../../shared/utils/bill-slug.ts";
import { getBillStatus } from "../../shared/utils/bill-status.ts";
import {
  buildDeliberationProgress,
  type DeliberationStage,
} from "../../shared/utils/deliberation-progress.ts";
import {
  type Bill,
  type BillDetail,
  countPublishedBillsBySession,
  findPublishedBillDetailByNumber,
  findPublishedBillsBySessionId,
  findRecentlyDecidedPublishedBills,
} from "../repositories/bill-repository.ts";

/*
 * 公開ページ（トップ・会期・議案の詳細）に渡すデータを組み立てる。
 * 公開した議案だけを読む（findPublished…）。画面に要る値だけを渡し、
 * 管理用の列（公開の状態など）は渡さない。
 * today は日本時間の `YYYY-MM-DD`（会期中かどうかの判断に使う）。
 *
 * 会期は、公開した議案が1件でもあるものだけを出す。取り込みは会期の行を
 * 自動で作るので、管理者が議案を公開するまでは、会期も公開ページに出さない。
 */

export type SessionSummary = {
  slug: string;
  name: string;
  /** 「第445回」。回次が分からなければ null。 */
  numberLabel: string | null;
  openedOn: string | null;
  closedOn: string | null;
  status: AssemblySessionStatus;
  sourceUrl: string;
  /** 公開している議案の件数。 */
  billCount: number;
};

export type BillListItem = {
  slug: string;
  series: BillNumberSeries;
  numberLabel: string;
  title: string;
  kind: BillKind;
  status: BillStatus;
  result: BillResult | null;
  decidedOn: string | null;
};

export type BillSeriesGroup = {
  series: BillNumberSeries;
  bills: BillListItem[];
};

export type StatusCount = { status: BillStatus; count: number };

function toSessionSummary(
  session: AssemblySession,
  today: string,
  billCount: number
): SessionSummary {
  return {
    slug: formatAssemblySessionSlug(session),
    name: formatAssemblySessionName(session),
    numberLabel:
      session.sessionNumber === null
        ? null
        : formatAssemblySessionNumber(session.sessionNumber),
    openedOn: session.openedOn,
    closedOn: session.closedOn,
    status: getAssemblySessionStatus(session, today),
    sourceUrl: session.sourceUrl,
    billCount,
  };
}

function toBillListItem(bill: Bill, sessionHasClosed: boolean): BillListItem {
  const numbered = { series: bill.numberSeries, number: bill.number };
  return {
    slug: formatBillSlug(numbered),
    series: bill.numberSeries,
    numberLabel: formatBillNumber(numbered),
    title: bill.title,
    kind: bill.kind,
    status: getBillStatus(bill, sessionHasClosed),
    result: bill.result,
    decidedOn: bill.decidedOn,
  };
}

/** 状況ごとの件数。0件のものは入れない。並びは BILL_STATUSES の順。 */
function countStatuses(items: readonly BillListItem[]): StatusCount[] {
  const counts = new Map<BillStatus, number>();
  for (const item of items) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([status, count]) => ({ status, count }))
    .sort(
      (a, b) =>
        BILL_STATUSES.indexOf(a.status) - BILL_STATUSES.indexOf(b.status)
    );
}

/** 議案を、番号の区分（知事提出・報告・議員提出・委員会提出）ごとにまとめる。順は保つ。 */
function groupBySeries(items: readonly BillListItem[]): BillSeriesGroup[] {
  const groups: BillSeriesGroup[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.series === item.series) {
      last.bills.push(item);
    } else {
      groups.push({ series: item.series, bills: [item] });
    }
  }
  return groups;
}

/** 会期をまたぐ一覧（最近の議決・注目の議案・テーマ・検索）の1件。会期の名前も出す。 */
export type SessionBillEntry = {
  session: { slug: string; name: string };
  bill: BillListItem;
};

export type RecentDecision = SessionBillEntry;

/** 議案と会期を、会期をまたぐ一覧の1件にする。 */
export function toSessionBillEntry(
  { bill, session }: { bill: Bill; session: AssemblySession },
  today: string
): SessionBillEntry {
  return {
    session: {
      slug: formatAssemblySessionSlug(session),
      name: formatAssemblySessionName(session),
    },
    bill: toBillListItem(
      bill,
      getAssemblySessionStatus(session, today) === "closed"
    ),
  };
}

export type HomePageData = {
  featured: {
    session: SessionSummary;
    statusCounts: StatusCount[];
    /** 会期中なら、今日が会期の何日目か。 */
    dayOfSession: number | null;
  } | null;
  recentDecisions: RecentDecision[];
  sessions: SessionSummary[];
};

/** トップ。開会中（なければ直近）の会期と、最近議決された議案、会期の一覧。 */
export async function loadHomePage(
  db: Database,
  today: string
): Promise<HomePageData> {
  const [allSessions, counts, recent] = await Promise.all([
    findAssemblySessions(db),
    countPublishedBillsBySession(db),
    findRecentlyDecidedPublishedBills(db, 5),
  ]);
  const countBySession = new Map(
    counts.map(({ sessionId, count }) => [sessionId, count])
  );
  const sessions = allSessions.filter(
    (session) => (countBySession.get(session.id) ?? 0) > 0
  );
  const featuredSession = pickFeaturedSession(sessions, today);

  let featured: HomePageData["featured"] = null;
  if (featuredSession) {
    const summary = toSessionSummary(
      featuredSession,
      today,
      countBySession.get(featuredSession.id) ?? 0
    );
    const bills = await findPublishedBillsBySessionId(db, featuredSession.id);
    featured = {
      session: summary,
      dayOfSession:
        summary.status === "in_session" && summary.openedOn
          ? countSessionDays(summary.openedOn, today)
          : null,
      statusCounts: countStatuses(
        bills.map((bill) => toBillListItem(bill, summary.status === "closed"))
      ),
    };
  }

  return {
    featured,
    recentDecisions: recent.map((entry) => toSessionBillEntry(entry, today)),
    sessions: sessions.map((session) =>
      toSessionSummary(session, today, countBySession.get(session.id) ?? 0)
    ),
  };
}

/** 会期の一覧。新しい順。 */
export async function loadSessionList(
  db: Database,
  today: string
): Promise<SessionSummary[]> {
  const [sessions, counts] = await Promise.all([
    findAssemblySessions(db),
    countPublishedBillsBySession(db),
  ]);
  const countBySession = new Map(
    counts.map(({ sessionId, count }) => [sessionId, count])
  );
  return sessions
    .filter((session) => (countBySession.get(session.id) ?? 0) > 0)
    .map((session) =>
      toSessionSummary(session, today, countBySession.get(session.id) ?? 0)
    );
}

async function findSessionBySlug(
  db: Database,
  slug: string
): Promise<AssemblySession | null> {
  const term = parseAssemblySessionSlug(slug);
  return term ? findAssemblySessionByTerm(db, term) : null;
}

export type SessionPageData = {
  session: SessionSummary;
  filter: BillListFilter;
  facets: BillListFacets;
  /** 絞り込んだあとの件数。 */
  shownCount: number;
  groups: BillSeriesGroup[];
  /** 公開している請願・陳情の件数（0 なら、請願・陳情の一覧へのリンクを出さない）。 */
  petitionCount: number;
  /** 公開している発言通告の発言者の数（0 なら、発言通告のページへのリンクを出さない）。 */
  questionNoticeCount: number;
};

/**
 * 会期のページ。会期がないか、公開した議案も請願・陳情も発言通告もなければ null（404 にする）。
 */
export async function loadSessionPage(
  db: Database,
  slug: string,
  filter: BillListFilter,
  today: string
): Promise<SessionPageData | null> {
  const session = await findSessionBySlug(db, slug);
  if (!session) {
    return null;
  }
  const [bills, petitionCount, questionNoticeCount] = await Promise.all([
    findPublishedBillsBySessionId(db, session.id),
    countPublishedPetitionsBySessionId(db, session.id),
    countPublishedQuestionNotices(db, session.id),
  ]);
  if (bills.length === 0 && petitionCount === 0 && questionNoticeCount === 0) {
    return null;
  }
  const summary = toSessionSummary(session, today, bills.length);
  const items = bills.map((bill) =>
    toBillListItem(bill, summary.status === "closed")
  );
  const shown = filterBillEntries(items, filter);
  return {
    session: summary,
    filter,
    facets: countBillFacets(items, filter),
    shownCount: shown.length,
    groups: groupBySeries(shown),
    petitionCount,
    questionNoticeCount,
  };
}

export type BillPageData = {
  session: SessionSummary;
  bill: BillListItem & {
    submitter: BillSubmitter;
    submittingCommittee: string | null;
    introducedOn: string | null;
    sourceUrl: string;
    /** このサイトで議案の情報を最後に更新した日（日本時間）。 */
    updatedOn: string | null;
  };
  progress: DeliberationStage[];
  /** 解説（ふつう・くわしく）。解説のない議案は null。 */
  explanations: ExplanationPanels | null;
  /** この議案の訂正の記録（新しい順）。 */
  corrections: Correction[];
  /** この議案に付いているテーマ（並び順）。 */
  themes: ThemeLink[];
};

/**
 * 議案の詳細のページのデータを組み立てる。解説は、渡したもの（公開ページなら公開した版、
 * プレビューなら書きかけの版）を出す。
 */
export function buildBillPageData(
  detail: BillDetail,
  today: string,
  extras: Pick<BillPageData, "explanations" | "corrections" | "themes">
): BillPageData {
  const summary = toSessionSummary(detail.session, today, 0);
  const item = toBillListItem(detail.bill, summary.status === "closed");
  return {
    session: summary,
    bill: {
      ...item,
      submitter: detail.bill.submitter,
      submittingCommittee: detail.bill.submittingCommittee,
      introducedOn: detail.bill.introducedOn,
      sourceUrl: detail.bill.sourceUrl,
      updatedOn: isoTimestampToJapanDate(detail.bill.updatedAt),
    },
    progress: buildDeliberationProgress(detail.bill, detail.steps, item.status),
    ...extras,
  };
}

/** 議案の詳細。会期・議案がないか、下書きなら null（404 にする）。 */
export async function loadBillPage(
  db: Database,
  sessionSlug: string,
  billSlug: string,
  today: string
): Promise<BillPageData | null> {
  const numbered = parseBillSlug(billSlug);
  if (!numbered) {
    return null;
  }
  const session = await findSessionBySlug(db, sessionSlug);
  if (!session) {
    return null;
  }
  const detail = await findPublishedBillDetailByNumber(db, {
    sessionId: session.id,
    numberSeries: numbered.series,
    number: numbered.number,
  });
  if (!detail) {
    return null;
  }
  // 解説は、公開したものの公開した版だけを読む。
  const [explanations, corrections, themes] = await Promise.all([
    findPublishedExplanations(db, detail.bill.id),
    findCorrectionsByBillId(db, detail.bill.id),
    findThemesForBill(db, detail.bill.id),
  ]);
  return buildBillPageData(detail, today, {
    explanations: buildExplanationPanels(explanations),
    corrections,
    themes: themes.map(toThemeLink),
  });
}
