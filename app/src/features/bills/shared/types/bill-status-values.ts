/**
 * 議案の「いまの状況」。DB の列ではなく、議決の結果・番号の区分・会期の日程から
 * 決める（shared/utils/bill-status.ts）。会期のページの「結果」での絞り込みにも使う。
 * - pending: 審議中（会期中で、まだ結果がない）
 * - adopted: 可決・同意・承認・認定など、議会が認めたもの
 * - rejected: 否決・不同意・不承認・不認定
 * - continued: 継続審査（次の会期以降も審査を続ける）
 * - ended: 撤回・審議未了（結論を出さずに終わった）
 * - reported: 専決処分の報告で、採決のないもの
 * - unrecorded: 会期は終わったが、このサイトに結果がまだない
 */
export const BILL_STATUSES = [
  "pending",
  "adopted",
  "rejected",
  "continued",
  "ended",
  "reported",
  "unrecorded",
] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];
