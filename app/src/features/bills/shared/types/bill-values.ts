/**
 * 議案と審議の経過の列が取りうる値。DB の CHECK 制約（db/schema/bills.ts）と
 * TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 */

/**
 * 番号の区分。県議会の番号の頭に付く字で分かれる。
 * - governor: 「第N号」知事提出議案（予算案・条例案・事件案・人事案）
 * - report: 「報第N号」専決処分の報告
 * - member: 「議第N号」議員提出議案
 * - committee: 「委第N号」委員会提出議案
 * 番号は会期ごとに、区分ごとに1から振られる。
 */
export const BILL_NUMBER_SERIES = [
  "governor",
  "report",
  "member",
  "committee",
] as const;
export type BillNumberSeries = (typeof BILL_NUMBER_SERIES)[number];

/**
 * 議案の種類。県は議案ごとの種類を公開していないので、件名から判断する。
 * 判断できないものは unknown にする。
 */
export const BILL_KINDS = [
  "budget",
  "ordinance",
  "case",
  "personnel",
  "accounts",
  "opinion",
  "resolution",
  "rule",
  "report",
  "other",
  "unknown",
] as const;
export type BillKind = (typeof BILL_KINDS)[number];

/** 提出者の区分。 */
export const BILL_SUBMITTERS = ["governor", "member", "committee"] as const;
export type BillSubmitter = (typeof BILL_SUBMITTERS)[number];

/** 番号の区分ごとの提出者。専決処分の報告は知事が出す。 */
export const BILL_SUBMITTER_BY_SERIES: Record<BillNumberSeries, BillSubmitter> =
  {
    governor: "governor",
    report: "governor",
    member: "member",
    committee: "committee",
  };

/**
 * 議決の結果。県議会のページに出る語に合わせる。
 * 継続審査は途中の結果で、のちの会期で認定などに変わる。
 */
export const BILL_RESULTS = [
  "passed",
  "passed_as_is",
  "passed_amended",
  "rejected",
  "consented",
  "not_consented",
  "certified",
  "not_certified",
  "passed_as_is_and_certified",
  "approved",
  "not_approved",
  "continued",
  "withdrawn",
  "unfinished",
] as const;
export type BillResult = (typeof BILL_RESULTS)[number];

/** 公開の状態。公開ページには published だけを出す。 */
export const BILL_PUBLISH_STATUSES = ["draft", "published"] as const;
export type BillPublishStatus = (typeof BILL_PUBLISH_STATUSES)[number];

/**
 * 審議の経過の段階。起きる順に並べる（同じ日の並べ替えに使う）。
 * - introduced: 本会議に上程
 * - referred: 委員会に付託（予算案は複数の委員会に分けて付託される）
 * - committee_decided: 委員会での採決
 * - decided: 本会議での採決（継続審査・撤回もここに入る）
 */
export const BILL_DELIBERATION_STEPS = [
  "introduced",
  "referred",
  "committee_decided",
  "decided",
] as const;
export type BillDeliberationStep = (typeof BILL_DELIBERATION_STEPS)[number];

/** 委員会の名前を持つ段階。 */
export const COMMITTEE_STEPS = [
  "referred",
  "committee_decided",
] as const satisfies readonly BillDeliberationStep[];

/** 結果を持つ段階。 */
export const RESULT_STEPS = [
  "committee_decided",
  "decided",
] as const satisfies readonly BillDeliberationStep[];
