import type {
  BillDeliberationStep,
  BillKind,
  BillNumberSeries,
  BillPublishStatus,
  BillResult,
  BillSubmitter,
} from "../types/bill-values.ts";

/** 番号の区分の表示名（県議会のページの見出しに合わせる）。 */
export const BILL_NUMBER_SERIES_LABELS: Record<BillNumberSeries, string> = {
  governor: "知事提出議案",
  report: "専決処分報告",
  member: "議員提出議案",
  committee: "委員会提出議案",
};

/** 議案の種類の表示名。 */
export const BILL_KIND_LABELS: Record<BillKind, string> = {
  budget: "予算",
  ordinance: "条例",
  case: "事件",
  personnel: "人事",
  accounts: "決算",
  opinion: "意見書",
  resolution: "決議",
  rule: "規則",
  report: "報告",
  other: "その他",
  unknown: "不明",
};

/** 提出者の区分の表示名。 */
export const BILL_SUBMITTER_LABELS: Record<BillSubmitter, string> = {
  governor: "知事",
  member: "議員",
  committee: "委員会",
};

/** 議決の結果の表示名（県議会のページに出る語）。 */
export const BILL_RESULT_LABELS: Record<BillResult, string> = {
  passed: "可決",
  passed_as_is: "原案可決",
  passed_amended: "修正可決",
  rejected: "否決",
  consented: "同意",
  not_consented: "不同意",
  certified: "認定",
  not_certified: "不認定",
  passed_as_is_and_certified: "原案可決及び認定",
  approved: "承認",
  not_approved: "不承認",
  continued: "継続審査",
  withdrawn: "撤回",
  unfinished: "審議未了",
};

/** 公開の状態の表示名。 */
export const BILL_PUBLISH_STATUS_LABELS: Record<BillPublishStatus, string> = {
  draft: "下書き",
  published: "公開",
};

/** 審議の経過の段階の表示名。 */
export const BILL_DELIBERATION_STEP_LABELS: Record<
  BillDeliberationStep,
  string
> = {
  introduced: "上程",
  referred: "委員会付託",
  committee_decided: "委員会採決",
  decided: "本会議採決",
};
