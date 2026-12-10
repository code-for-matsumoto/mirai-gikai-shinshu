/**
 * 会期が、ある日（`YYYY-MM-DD`）に開会前・会期中・閉会のどれにあたるか。
 * 日付は文字列のまま比べる（`YYYY-MM-DD` は辞書順と日付の順が一致する）。
 */
export type AssemblySessionStatus =
  | "upcoming"
  | "in_session"
  | "closed"
  | "unknown";

type SessionPeriod = { openedOn: string | null; closedOn: string | null };

export function getAssemblySessionStatus(
  session: SessionPeriod,
  today: string
): AssemblySessionStatus {
  if (session.closedOn !== null && session.closedOn < today) {
    return "closed";
  }
  if (session.openedOn === null) {
    return "unknown";
  }
  if (today < session.openedOn) {
    return "upcoming";
  }
  return "in_session";
}

/** 会期の状態の表示名。 */
export const ASSEMBLY_SESSION_STATUS_LABELS: Record<
  AssemblySessionStatus,
  string
> = {
  upcoming: "開会前",
  in_session: "会期中",
  closed: "閉会",
  unknown: "日程未定",
};

/**
 * トップに出す会期を選ぶ。会期中のものがあればそれを、なければ、
 * すでに開会した会期のうち最も新しいものを返す。どちらもなければ、
 * 開会前のうち最も早いもの（次の会期）を返す。
 * sessions は新しい順（年・月の降順）に並んでいること。
 */
export function pickFeaturedSession<T extends SessionPeriod>(
  sessions: readonly T[],
  today: string
): T | null {
  const inSession = sessions.find(
    (session) => getAssemblySessionStatus(session, today) === "in_session"
  );
  if (inSession) {
    return inSession;
  }
  const latestClosed = sessions.find(
    (session) => getAssemblySessionStatus(session, today) === "closed"
  );
  if (latestClosed) {
    return latestClosed;
  }
  const upcoming = sessions.filter(
    (session) => getAssemblySessionStatus(session, today) === "upcoming"
  );
  return upcoming.at(-1) ?? sessions[0] ?? null;
}
