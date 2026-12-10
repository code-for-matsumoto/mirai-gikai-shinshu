import type {
  ListedSession,
  SessionTerm,
} from "../types/assembly-site-pages.ts";

/** 閉会から何日のあいだ、議決結果の更新を見に行くか。 */
export const DAYS_AFTER_CLOSING = 60;
/**
 * 閉会日の分からない会期（DB にない会期を含む）を見に行く範囲。
 * 会期の月の1日から数える。会期は1か月ほどなので、閉会から60日ほどを含む。
 */
export const DAYS_FROM_TERM_START = 120;
/** 1回の実行で見に行く会期の数の上限。 */
export const MAX_SESSIONS_PER_RUN = 4;

/** DB にある会期のうち、対象の判断に使う列。 */
export type KnownSession = SessionTerm & { closedOn: string | null };

function termKey(term: SessionTerm): string {
  return `${term.kind}-${term.year}-${term.month}`;
}

/** `YYYY-MM-DD` に日数を足す（タイムゾーンを使わない）。 */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function termStart(term: SessionTerm): string {
  return `${String(term.year).padStart(4, "0")}-${String(term.month).padStart(2, "0")}-01`;
}

/**
 * 一覧に載っている会期のうち、今回見に行くものを、新しい順に選ぶ。
 * - 閉会日が分かっている会期: 閉会から DAYS_AFTER_CLOSING 日以内
 * - 閉会日が分からない会期（一覧に新しく現れた会期を含む）: 会期の月の1日から
 *   DAYS_FROM_TERM_START 日以内（これから開かれる会期も含む）
 * - terms を渡したときは、その会期だけ（管理者が手で起動したとき）
 * 一覧の古い会期をすべて「新しく現れた」とみなさないよう、日付で絞る。
 */
export function selectTargetSessions(input: {
  listed: ListedSession[];
  known: KnownSession[];
  today: string;
  terms?: SessionTerm[];
  maxSessions?: number;
}): ListedSession[] {
  const knownByKey = new Map(
    input.known.map((session) => [termKey(session), session])
  );
  const requested = input.terms ? new Set(input.terms.map(termKey)) : null;
  const targets = input.listed.filter((listed) => {
    const key = termKey(listed.term);
    if (requested) {
      return requested.has(key);
    }
    const closedOn = knownByKey.get(key)?.closedOn ?? null;
    if (closedOn !== null) {
      return input.today <= addDays(closedOn, DAYS_AFTER_CLOSING);
    }
    return input.today <= addDays(termStart(listed.term), DAYS_FROM_TERM_START);
  });
  return targets
    .sort((a, b) => termStart(b.term).localeCompare(termStart(a.term)))
    .slice(0, input.maxSessions ?? MAX_SESSIONS_PER_RUN);
}

/** 時刻を、日本時間の日付（`YYYY-MM-DD`）にする。 */
export function toJapanDate(date: Date): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}
