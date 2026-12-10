import type { Correction } from "../types/policy-document.ts";

/**
 * 訂正の記録を、新しい日付の順に並べる。同じ日のものは、渡した順のまま。
 * 渡した配列は変えない。
 */
export function sortCorrectionsNewestFirst(
  corrections: readonly Correction[]
): Correction[] {
  return [...corrections].sort((a, b) =>
    a.date === b.date ? 0 : a.date < b.date ? 1 : -1
  );
}
