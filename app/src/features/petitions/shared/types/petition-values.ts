/**
 * 請願・陳情の列が取りうる値。DB の CHECK 制約（db/schema/petitions.ts）と
 * TypeScript の型の両方を、この配列から作る。
 * 値を足すときは、ここに足してから `pnpm db:generate` でマイグレーションを作る。
 *
 * 請願者・陳情者（出した人や団体）の名前と住所は、列として持たない（AGENTS.md の「扱う情報」）。
 */

/**
 * 区分。受理番号の頭に付く字で分かれる。
 * - seigan: 「請第N号」請願（議員の紹介を受けて出すもの）
 * - chinjo: 「陳第N号」陳情
 * 受理番号は、県議会議員の任期（4年）の間、区分ごとに通しで振られる。
 */
export const PETITION_KINDS = ["seigan", "chinjo"] as const;
export type PetitionKind = (typeof PETITION_KINDS)[number];

/**
 * 審査の結果。県議会のページの「審査結果」の欄に出る語に合わせる。
 * 継続審査は途中の結果で、のちの定例会で採択などに変わる。
 * 結果がまだない（審査中）ときは、列を空にする。
 */
export const PETITION_RESULTS = [
  "adopted",
  "rejected",
  "continued",
  "withdrawn",
  "unfinished",
] as const;
export type PetitionResult = (typeof PETITION_RESULTS)[number];

/** 公開の状態。取り込んだ請願・陳情は下書きで入り、管理者が確かめて公開する。 */
export const PETITION_PUBLISH_STATUSES = ["draft", "published"] as const;
export type PetitionPublishStatus = (typeof PETITION_PUBLISH_STATUSES)[number];

/**
 * 「変更の候補」にする列。県議会サイトから読む事実だけ
 * （付託された委員会は、県のページに載っていないので含めない）。
 */
export const PETITION_CHANGE_FIELDS = ["title", "result", "decidedOn"] as const;
export type PetitionChangeField = (typeof PETITION_CHANGE_FIELDS)[number];

/** 1つの列の変更。 */
export type PetitionFieldChange = {
  field: PetitionChangeField;
  from: string | null;
  to: string | null;
};

/**
 * 候補の状態（議案の変更の候補と同じ）。
 * - pending: 管理者の判断待ち。1つの請願・陳情に1つまで
 * - applied: 反映した
 * - dismissed: 反映しないことにした（同じ変更は、もう候補にしない）
 */
export const PETITION_CHANGE_CANDIDATE_STATUSES = [
  "pending",
  "applied",
  "dismissed",
] as const;
export type PetitionChangeCandidateStatus =
  (typeof PETITION_CHANGE_CANDIDATE_STATUSES)[number];
