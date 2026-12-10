import type { BillStatus } from "../types/bill-status-values.ts";
import type { BillNumberSeries, BillResult } from "../types/bill-values.ts";

/** 議決の結果ごとの、いまの状況。 */
const STATUS_BY_RESULT: Record<BillResult, BillStatus> = {
  passed: "adopted",
  passed_as_is: "adopted",
  passed_amended: "adopted",
  consented: "adopted",
  certified: "adopted",
  passed_as_is_and_certified: "adopted",
  approved: "adopted",
  rejected: "rejected",
  not_consented: "rejected",
  not_certified: "rejected",
  not_approved: "rejected",
  continued: "continued",
  withdrawn: "ended",
  unfinished: "ended",
};

/**
 * 議案のいまの状況を決める。
 * - 結果があれば、結果から決める
 * - 専決処分の報告（報第N号）で結果がなければ、採決のない報告とみなす
 *   （承認を求める報告は、採決のあとに結果が入る）
 * - 会期が終わっていなければ審議中、終わっていれば「結果を確認中」
 */
export function getBillStatus(
  bill: { numberSeries: BillNumberSeries; result: BillResult | null },
  sessionHasClosed: boolean
): BillStatus {
  if (bill.result !== null) {
    return STATUS_BY_RESULT[bill.result];
  }
  if (bill.numberSeries === "report") {
    return "reported";
  }
  return sessionHasClosed ? "unrecorded" : "pending";
}

/** いまの状況の表示名（絞り込みの選択肢にも使う）。 */
export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  pending: "審議中",
  adopted: "可決・同意など",
  rejected: "否決など",
  continued: "継続審査",
  ended: "撤回・審議未了",
  reported: "報告（採決なし）",
  unrecorded: "結果を確認中",
};
