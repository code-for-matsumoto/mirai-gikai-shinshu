/**
 * 名簿（会派・議員・委員会）の列が取りうる値。DB の CHECK 制約と
 * TypeScript の型の両方を、この配列から作る。表示名は roster-labels.ts。
 */

/**
 * 名簿の版の状態。取り込みは、県議会サイトの名簿が変わるたびに版を1つ作る。
 * - draft: 下書き。管理者が確かめるまで公開ページに出ない（同時に1つまで）
 * - published: 公開した版。いちばん新しく公開したものが公開ページに出る。
 *   前の版も消さずに残し、会派の所属の移り変わりを示すのに使う
 * - discarded: 管理者が「公開しない」とした版。同じ内容の版は、次の取り込みで作らない
 */
export const ROSTER_SNAPSHOT_STATUSES = [
  "draft",
  "published",
  "discarded",
] as const;
export type RosterSnapshotStatus = (typeof ROSTER_SNAPSHOT_STATUSES)[number];

/** 会派の区別。県議会サイトの党派別議員名簿は、無所属の議員も1つの欄にまとめて載せる。 */
export const FACTION_KINDS = ["faction", "independent"] as const;
export type FactionKind = (typeof FACTION_KINDS)[number];

/** 委員会の種別。 */
export const COMMITTEE_KINDS = [
  // 常任委員会（総務企画警察委員会など）
  "standing",
  // 議会運営委員会
  "steering",
  // 特別委員会（決算特別委員会など）
  "special",
] as const;
export type CommitteeKind = (typeof COMMITTEE_KINDS)[number];

/** 委員会での役職。 */
export const COMMITTEE_ROLES = ["chair", "vice_chair", "member"] as const;
export type CommitteeRole = (typeof COMMITTEE_ROLES)[number];
