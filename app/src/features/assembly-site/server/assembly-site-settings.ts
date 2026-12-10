import { REPOSITORY_URL } from "#src/lib/site.ts";

/**
 * 県議会サイトの取得の設定。県のサイトに負担をかけないよう、
 * 間隔と1回あたりのページ数に上限を設ける。
 */

/** 起点のページ（定例会等の状況）。ここからリンクを辿り、ほかの URL は組み立てない。 */
export const SESSION_LIST_URL =
  "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/index.html";

/**
 * 取得してよい URL かどうか。県のサイト（起点と同じホスト、https）だけを認める。
 * ページの中のリンクを辿るので、県のサイトの外（会議録検索システムなど）を
 * 指すリンクがあっても、取りに行かないようにする。
 */
export function isAssemblySiteUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    parsed.hostname === new URL(SESSION_LIST_URL).hostname
  );
}

/**
 * 1回の実行で取得するページの上限（一覧を含む）。会期1つで5ページほど
 * （会期のページ・会期日程・議案の一覧3つ）、会期は4つまで選ぶ。
 */
export const MAX_PAGES_PER_RUN = 24;

/**
 * 1回の実行で取得する、請願・陳情の一覧のページの上限。会期1つで1ページ、会期は4つまで。
 * 請願・陳情のページは会期のページから辿るので、議案と同じ実行で読むが、
 * 議案の上限（MAX_PAGES_PER_RUN）とは別に数える（議案のページを減らさないため）。
 */
export const MAX_PETITION_PAGES_PER_RUN = 4;

/**
 * 1回の実行で取得する、発言通告のページの上限。会期1つで1ページ、会期は4つまで。
 * 請願・陳情と同じく、議案の上限（MAX_PAGES_PER_RUN）とは別に数える。
 */
export const MAX_QUESTION_NOTICE_PAGES_PER_RUN = 4;

/**
 * 名簿の起点のページ（議員の紹介）。ここから、党派別・選挙区別・委員会別の
 * 名簿へのリンクを、リンクの文字を手がかりに辿る。
 */
export const ROSTER_INDEX_URL =
  "https://www.pref.nagano.lg.jp/gikai/gikai/giin/index.html";

/**
 * 名簿の取り込みの1回で取得するページの上限。起点と3つの名簿で4ページ。
 * 議案の取り込みとは別の実行なので、議案の上限（MAX_PAGES_PER_RUN）は使わない。
 */
export const MAX_ROSTER_PAGES_PER_RUN = 4;

/** ページを取得する間隔（Workflow の step.sleep に渡す）。 */
export const FETCH_INTERVAL = "2 seconds";

/** 1ページの取得を待つ上限。 */
export const FETCH_TIMEOUT_MS = 15_000;

/**
 * 取得に使う User-Agent。HTTP のヘッダーには ASCII しか入らないので、
 * サイトの名前はリポジトリの名前で表し、連絡先としてリポジトリの URL を入れる。
 */
export const USER_AGENT = `${new URL(REPOSITORY_URL).pathname.split("/").at(-1)}/1.0 (+${REPOSITORY_URL})`;

/**
 * 取得記録（fetch_records）を残す日数。これより古い記録は、取り込みのたびに消す。
 * 180日あれば、定例会2回分（前の定例会の取り込みの様子）をさかのぼれる。
 * URL ごとの最新の成功の記録は、古くても残す（出典の「最終確認日」に使うため）。
 */
export const FETCH_RECORD_RETENTION_DAYS = 180;

/** 取り込みの実行の記録（assembly_site_import_runs）を残す日数。1日2行なので、1年分残す。 */
export const IMPORT_RUN_RETENTION_DAYS = 365;

/**
 * 1回の取り込みで消す記録の上限（表ごと）。ふだん1回で増えるのは25行ほどなので、
 * 消し始めた最初の数回のほかは、上限に届かない。D1 の書き込みの回数を一度に使いすぎないため。
 */
export const RECORD_PRUNE_LIMIT = 1000;
