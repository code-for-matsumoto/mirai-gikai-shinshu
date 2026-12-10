/**
 * 県議会サイトの名簿（議員の紹介）のページを読んだ結果。
 * 載せるのは、県議会サイトが公開している公人としての情報だけ
 * （氏名・ふりがな・選挙区・会派・委員会の所属と役職）。
 * ページにある顔写真・住所・電話番号・個人のサイトへのリンクなどは、読み取りの段階で捨てる。
 */

import type { CommitteeRole } from "#src/features/roster/shared/types/roster-values.ts";

/** 「議員の紹介」のページから辿る、3つの名簿のページ。 */
export type RosterIndexPage = {
  factionRosterUrl: string;
  districtRosterUrl: string;
  committeeRosterUrl: string;
};

/** 党派別議員名簿の1行。 */
export type ParsedFactionMember = {
  /** 氏名（姓と名の間は半角の空白1つ。分けられないときは空白なし）。 */
  name: string;
  /** 会派の中の役職（「団長」「副幹事長・第一部会長」）。なければ null。 */
  role: string | null;
};

/** 党派別議員名簿の、会派1つ分。 */
export type ParsedFaction = {
  /** 正式名（「自由民主党県議団」「無所属」）。 */
  name: string;
  /** 見出しの人数（「（24人）」）。 */
  listedCount: number;
  members: ParsedFactionMember[];
};

/** 党派別議員名簿のページ。 */
export type FactionRosterPage = {
  /** 「令和8年8月12日現在」の日付。 */
  asOf: string;
  factions: ParsedFaction[];
};

/** 選挙区別議員名簿の1行。連絡先・住所の列は読まない。 */
export type ParsedDistrictMember = {
  familyName: string;
  /** 姓と名を分けられないとき（「グレート無茶」）は null。 */
  givenName: string | null;
  familyNameKana: string;
  givenNameKana: string | null;
  /** 所属党派の列の略称（「自民党」「改革信」）。空なら null。 */
  factionShortName: string | null;
  /** 県議会サイトの、その議員の紹介のページ。 */
  profileUrl: string | null;
};

export type ParsedDistrict = {
  /** ページの中のアンカーの名前（「naganosi」）。公開ページの URL のアンカーに使う。 */
  slug: string;
  /** 「長野市・上水内郡」 */
  name: string;
  /** 定数。 */
  seats: number;
  members: ParsedDistrictMember[];
};

/** 選挙区別議員名簿のページ。 */
export type DistrictRosterPage = {
  /** ページの「更新日」。 */
  updatedOn: string | null;
  /** 任期（「令和5年4月30日～令和9年4月29日」）。 */
  term: { startOn: string; endOn: string } | null;
  /** 所属党派の略称と正式名（ページの下の「自民党・・・自由民主党県議団」）。 */
  factionShortNames: { shortName: string; name: string }[];
  districts: ParsedDistrict[];
};

export type ParsedCommitteeMember = {
  name: string;
  /** 委員長・副委員長・委員の別。 */
  role: CommitteeRole;
};

export type ParsedCommittee = {
  /** 「総務企画警察委員会」 */
  name: string;
  /** 定数。 */
  seats: number;
  /** 欠員（「欠員１」）。書いていなければ 0。 */
  vacancies: number;
  members: ParsedCommitteeMember[];
};

/** 委員会別議員名簿のページ。 */
export type CommitteeRosterPage = {
  updatedOn: string | null;
  committees: ParsedCommittee[];
};
