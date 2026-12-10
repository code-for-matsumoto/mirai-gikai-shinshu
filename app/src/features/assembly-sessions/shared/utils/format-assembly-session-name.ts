import type { AssemblySessionKind } from "../types/assembly-session-values.ts";
import { ASSEMBLY_SESSION_KIND_LABELS } from "./assembly-session-labels.ts";
import {
  formatJapaneseEraYear,
  toGregorianYear,
  toHalfWidthDigits,
  toJapaneseEraYear,
} from "./japanese-date.ts";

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

const SESSION_NAME_PATTERN =
  /^(令和|平成)(元|[0-9]+)年([0-9]+)月(定例会|臨時会)$/;

/**
 * 「令和8年11月定例会」を、種別・西暦の年・月に分ける。
 * 前後と途中の空白は無視する。読めなければ null。
 */
export function parseAssemblySessionName(text: string): {
  kind: AssemblySessionKind;
  year: number;
  month: number;
} | null {
  const normalized = toHalfWidthDigits(text).replace(/\s/g, "");
  const match = SESSION_NAME_PATTERN.exec(normalized);
  if (!match) {
    return null;
  }
  const year = toGregorianYear(
    match[1],
    match[2] === "元" ? 1 : Number(match[2])
  );
  const month = Number(match[3]);
  if (year === null || month < 1 || month > 12) {
    return null;
  }
  const kind = (
    Object.entries(ASSEMBLY_SESSION_KIND_LABELS) as [
      AssemblySessionKind,
      string,
    ][]
  ).find(([, label]) => label === match[4])?.[0];
  return kind ? { kind, year, month } : null;
}
