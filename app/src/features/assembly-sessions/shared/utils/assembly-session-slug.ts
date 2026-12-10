import {
  ASSEMBLY_SESSION_KINDS,
  type AssemblySessionKind,
} from "../types/assembly-session-values.ts";

export type AssemblySessionTerm = {
  kind: AssemblySessionKind;
  year: number;
  month: number;
};

/**
 * 会期の URL に使う識別子（`2026-11-regular`）。
 * DB の id ではなく、会期を一意に決める「種別・年・月」から作る。
 * 取り込みをやり直して id が変わっても、URL が変わらないようにするため。
 * 年は元号が変わっても続く西暦で書く。
 */
export function formatAssemblySessionSlug(term: AssemblySessionTerm): string {
  const month = String(term.month).padStart(2, "0");
  return `${term.year}-${month}-${term.kind}`;
}

const SLUG_PATTERN = /^(\d{4})-(\d{2})-([a-z]+)$/;

/** 会期の識別子を、種別・年・月に戻す。読めなければ null。 */
export function parseAssemblySessionSlug(
  slug: string
): AssemblySessionTerm | null {
  const match = SLUG_PATTERN.exec(slug);
  if (!match) {
    return null;
  }
  const kind = ASSEMBLY_SESSION_KINDS.find((value) => value === match[3]);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (kind === undefined || month < 1 || month > 12) {
    return null;
  }
  return { kind, year, month };
}
