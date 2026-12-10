/**
 * 取得記録（fetch_records）の列が取りうる値。DB の CHECK 制約と
 * TypeScript の型の両方を、この配列から作る。
 */

/** 取得したページの種類。 */
export const FETCHED_PAGE_KINDS = [
  // 定例会等の状況（会期の一覧）
  "session_list",
  // 会期のページ（議案の一覧と会期日程へのリンク）
  "session",
  // 会期日程
  "schedule",
  // 議案の一覧（知事提出・議員提出・委員会提出）
  "bill_list",
  // 請願・陳情の一覧（受理番号・件名・審査結果）
  "petition_list",
  // 発言通告（一般質問・代表質問の発言者と質問の項目）
  "question_notice",
  // 議員の紹介（3つの名簿へのリンク）
  "roster_index",
  // 党派別議員名簿
  "faction_roster",
  // 選挙区別議員名簿
  "district_roster",
  // 委員会別議員名簿
  "committee_roster",
] as const;
export type FetchedPageKind = (typeof FETCHED_PAGE_KINDS)[number];

/** 取得の結果。 */
export const FETCH_OUTCOMES = [
  // 読めて、DB に反映した（変わっていなければ何も書かない）。
  "succeeded",
  // 取得できたが、ページの形が変わっていて読めなかった。
  "unreadable",
  // 通信に失敗したか、HTTP の状態が 200 番台でなかった。
  "fetch_failed",
  // 読めたが、DB への反映に失敗した。
  "import_failed",
] as const;
export type FetchOutcome = (typeof FETCH_OUTCOMES)[number];
