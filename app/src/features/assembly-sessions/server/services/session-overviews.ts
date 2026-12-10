import { countPendingCandidatesBySession } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import { countBillsBySession } from "#src/features/bills/server/repositories/bill-repository.ts";
import type { Database } from "#src/lib/database.ts";
import { formatAssemblySessionName } from "../../shared/utils/format-assembly-session-name.ts";
import { formatJapaneseDate } from "../../shared/utils/japanese-date.ts";
import { findAssemblySessions } from "../repositories/assembly-session-repository.ts";

/** 管理画面の会期の一覧の1行。議案の数と、判断待ちの候補の数を合わせる。 */
export type SessionOverview = {
  id: number;
  name: string;
  sessionNumber: number | null;
  period: string;
  bills: number;
  drafts: number;
  published: number;
  pendingCandidates: number;
};

function formatPeriod(
  openedOn: string | null,
  closedOn: string | null
): string {
  if (!openedOn && !closedOn) {
    return "日程はまだ分かりません";
  }
  return `${openedOn ? formatJapaneseDate(openedOn) : "？"} 〜 ${closedOn ? formatJapaneseDate(closedOn) : "？"}`;
}

/** 会期を新しい順に、議案と候補の数を付けて返す。 */
export async function findSessionOverviews(
  db: Database
): Promise<SessionOverview[]> {
  const [sessions, billCounts, pendingCounts] = await Promise.all([
    findAssemblySessions(db),
    countBillsBySession(db),
    countPendingCandidatesBySession(db),
  ]);
  return sessions.map((session) => {
    const counts = billCounts.get(session.id);
    return {
      id: session.id,
      name: formatAssemblySessionName(session),
      sessionNumber: session.sessionNumber,
      period: formatPeriod(session.openedOn, session.closedOn),
      bills: counts?.total ?? 0,
      drafts: counts?.draft ?? 0,
      published: counts?.published ?? 0,
      pendingCandidates: pendingCounts.get(session.id) ?? 0,
    };
  });
}
