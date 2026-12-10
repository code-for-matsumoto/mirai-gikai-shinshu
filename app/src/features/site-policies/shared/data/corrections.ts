import type { Correction } from "../types/policy-document.ts";

/*
 * 訂正の記録。解説の意味が変わる直しをしたら、ここに1件足す。
 * 一度足した記録は、消したり書き換えたりしない（訂正の方針: corrections-policy.ts）。
 * 並び順は問わない。ページでは新しい順に並べる。
 *
 * 解説をデータベースで持つようになったら、記録もデータベースに移す。
 */
export const CORRECTIONS: readonly Correction[] = [];
