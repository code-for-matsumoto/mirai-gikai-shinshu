/**
 * 議案の「変更の候補」（bill_change_candidates）の列が取りうる値。
 * 公開済みの議案について、県議会サイトの内容が DB と違うときに残す。
 */

/** 候補にする列。県議会サイトから読む事実だけ（種類は件名からの判断なので含めない）。 */
export const BILL_CHANGE_FIELDS = [
  "title",
  "submittingCommittee",
  "introducedOn",
  "decidedOn",
  "result",
] as const;
export type BillChangeField = (typeof BILL_CHANGE_FIELDS)[number];

/** 1つの列の変更。 */
export type BillFieldChange = {
  field: BillChangeField;
  from: string | null;
  to: string | null;
};

/**
 * 候補の状態。
 * - pending: 管理者の判断待ち。1つの議案に1つまで
 * - applied: 反映した
 * - dismissed: 反映しないことにした（同じ変更は、もう候補にしない）
 */
export const BILL_CHANGE_CANDIDATE_STATUSES = [
  "pending",
  "applied",
  "dismissed",
] as const;
export type BillChangeCandidateStatus =
  (typeof BILL_CHANGE_CANDIDATE_STATUSES)[number];
