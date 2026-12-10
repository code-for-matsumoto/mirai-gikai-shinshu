import type { AssemblySessionKind } from "../types/assembly-session-values.ts";
import { ASSEMBLY_SESSION_KIND_LABELS } from "./assembly-session-labels.ts";
import { formatJapaneseEraYear, toJapaneseEraYear } from "./japanese-date.ts";

/**
 * 会期の名前を、県議会と同じ「令和8年11月定例会」の形にする。
 * 元号は、その月の1日で決める（2019年5月は「令和元年5月」）。
 */
export function formatAssemblySessionName(session: {
  kind: AssemblySessionKind;
  year: number;
  month: number;
}): string {
  const kindLabel = ASSEMBLY_SESSION_KIND_LABELS[session.kind];
  const firstDay = `${String(session.year).padStart(4, "0")}-${String(session.month).padStart(2, "0")}-01`;
  const eraYear = toJapaneseEraYear(firstDay);
  const yearLabel = eraYear
    ? formatJapaneseEraYear(eraYear)
    : `${session.year}年`;
  return `${yearLabel}${session.month}月${kindLabel}`;
}

/** 通算の回次を「第446回」の形にする。 */
export function formatAssemblySessionNumber(sessionNumber: number): string {
  return `第${sessionNumber}回`;
}
