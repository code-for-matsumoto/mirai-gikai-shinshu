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
import {
  findOpenInterviewForPublic,
  isInterviewIntakeAccepting,
  isInterviewOpenForBill,
} from "../repositories/interview-repository.ts";

/*
 * 公開ページ（議案のページの入口・インタビューのページ）で読むもの。
 * どちらもエッジキャッシュに載るので、読む人によって変わる値を返さない。
 * 回答（interview_responses）は読まない。
 */

/**
 * 議案のページに、インタビューの入口を出すか。議案が公開されていて、公開している解説が
 * あり、インタビューを開いていて、サイト全体で受け付けているときだけ true。
 */
export async function loadInterviewEntrance(
  db: Database,
  sessionSlug: string,
  billSlug: string
): Promise<boolean> {
  const term = parseAssemblySessionSlug(sessionSlug);
  const numbered = parseBillSlug(billSlug);
  if (!term || !numbered) {
    return false;
  }
  return isInterviewOpenForBill(db, {
    sessionKind: term.kind,
    year: term.year,
    month: term.month,
    numberSeries: numbered.series,
    number: numbered.number,
  });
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
  const [interview, accepting] = await Promise.all([
    findOpenInterviewForPublic(db, target.billId),
    isInterviewIntakeAccepting(db),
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
  };
}
