import { formatAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { parseAssemblySessionSlug } from "#src/features/assembly-sessions/shared/utils/assembly-session-slug.ts";
import { loadChatTarget } from "#src/features/bill-chat/server/services/chat-material.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import {
  formatBillSlug,
  parseBillSlug,
} from "#src/features/bills/shared/utils/bill-slug.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  InterviewReportContent,
  InterviewReportStats,
} from "../../shared/types/interview-report-values.ts";
import {
  formatInterviewReportPeriod,
  hasFewReportResponses,
  interviewReportStanceRows,
} from "../../shared/utils/interview-report-views.ts";
import {
  findOpenInterviewForPublic,
  isInterviewIntakeAccepting,
  isInterviewOpenForBill,
} from "../repositories/interview-repository.ts";
import {
  findPublishedInterviewReport,
  hasPublishedInterviewReport,
  type PublicBillKey,
} from "../repositories/interview-report-repository.ts";

/*
 * 公開ページ（議案のページの入口・インタビューのページ・レポートのページ）で読むもの。
 * どれもエッジキャッシュに載るので、読む人によって変わる値を返さない。
 * 回答（interview_responses）は読まない。レポートは、公開した版と件数だけを読む。
 */

/** URL の会期と議案の区切りを、議案の鍵にする。読めなければ null。 */
function toBillKey(
  sessionSlug: string,
  billSlug: string
): PublicBillKey | null {
  const term = parseAssemblySessionSlug(sessionSlug);
  const numbered = parseBillSlug(billSlug);
  if (!term || !numbered) {
    return null;
  }
  return {
    sessionKind: term.kind,
    year: term.year,
    month: term.month,
    numberSeries: numbered.series,
    number: numbered.number,
  };
}

/**
 * 議案のページに、インタビューの入口を出すか。議案が公開されていて、公開している解説が
 * あり、インタビューを開いていて、サイト全体で受け付けているときだけ true。
 */
export async function loadInterviewEntrance(
  db: Database,
  sessionSlug: string,
  billSlug: string
): Promise<boolean> {
  const key = toBillKey(sessionSlug, billSlug);
  return key === null ? false : isInterviewOpenForBill(db, key);
}

/**
 * 議案のページから、AI インタビューのレポートにリンクするか。議案が公開されていて、
 * レポートを公開しているときだけ true。
 */
export async function loadInterviewReportLink(
  db: Database,
  sessionSlug: string,
  billSlug: string
): Promise<boolean> {
  const key = toBillKey(sessionSlug, billSlug);
  return key === null ? false : hasPublishedInterviewReport(db, key);
}

export type InterviewPageData = {
  session: { name: string; slug: string };
  bill: { title: string; numberLabel: string; slug: string };
  /**
   * 受け付けているか。閉じている・サイト全体で止めているときは false で、ページに
   * 「いまは受け付けていません」と出す。
   */
  open: boolean;
  /** 運営者が書いた「聞きたいこと」。受け付けているときだけ。 */
  goal: string | null;
  /** 公開しているレポートがあるか（あれば、レポートのページにリンクする）。 */
  reportPublished: boolean;
};

/**
 * インタビューのページ。議案が公開されていない・公開している解説がない議案は null（404）。
 * 議案と解説は、AI チャットと同じ公開ページ用の読み出しで読む。
 */
export async function loadInterviewPage(
  db: Database,
  sessionSlug: string,
  billSlug: string
): Promise<InterviewPageData | null> {
  const target = await loadChatTarget(db, { sessionSlug, billSlug });
  if (target === null) {
    return null;
  }
  const [interview, accepting, reportPublished] = await Promise.all([
    findOpenInterviewForPublic(db, target.billId),
    isInterviewIntakeAccepting(db),
    loadInterviewReportLink(db, sessionSlug, billSlug),
  ]);
  const { bill, session } = target.material.bill;
  const numbered = { series: bill.numberSeries, number: bill.number };
  const open = interview !== null && accepting;
  return {
    session: {
      name: formatAssemblySessionName(session),
      slug: formatAssemblySessionSlug(session),
    },
    bill: {
      title: bill.title,
      numberLabel: formatBillNumber(numbered),
      slug: formatBillSlug(numbered),
    },
    open,
    goal: open ? interview.goal : null,
    reportPublished,
  };
}

export type InterviewReportPageData = {
  session: { name: string; slug: string };
  bill: { title: string; numberLabel: string; slug: string };
  content: InterviewReportContent;
  stats: Pick<InterviewReportStats, "responseCount">;
  /** 回答を受け付けた期間（「令和8年12月9日〜令和8年12月11日」）。 */
  period: string;
  stanceRows: ReturnType<typeof interviewReportStanceRows>;
  /** 材料が少ない（10件より少ない）か。少なければ、読むときの注意を足して出す。 */
  fewResponses: boolean;
  /** はじめて公開した日時と、最後に公開（更新）した日時。 */
  firstPublishedAt: string;
  publishedAt: string;
  /** いまインタビューを受け付けているか（受け付けていれば、インタビューのページにリンクする）。 */
  interviewOpen: boolean;
};

/**
 * レポートのページ。議案が公開されていない・レポートを公開していなければ null（404）。
 * 返すのは公開した版と、DB から数えた件数だけ。回答は読まない。
 */
export async function loadInterviewReportPage(
  db: Database,
  sessionSlug: string,
  billSlug: string
): Promise<InterviewReportPageData | null> {
  const key = toBillKey(sessionSlug, billSlug);
  if (key === null) {
    return null;
  }
  const [report, interviewOpen] = await Promise.all([
    findPublishedInterviewReport(db, key),
    isInterviewOpenForBill(db, key),
  ]);
  if (report === null) {
    return null;
  }
  const numbered = {
    series: report.bill.numberSeries,
    number: report.bill.number,
  };
  return {
    session: {
      name: formatAssemblySessionName(report.session),
      slug: formatAssemblySessionSlug(report.session),
    },
    bill: {
      title: report.bill.title,
      numberLabel: formatBillNumber(numbered),
      slug: formatBillSlug(numbered),
    },
    content: report.content,
    stats: { responseCount: report.stats.responseCount },
    period: formatInterviewReportPeriod(report.stats),
    stanceRows: interviewReportStanceRows(report.stats),
    fewResponses: hasFewReportResponses(report.stats),
    firstPublishedAt: report.firstPublishedAt,
    publishedAt: report.publishedAt,
    interviewOpen,
  };
}
