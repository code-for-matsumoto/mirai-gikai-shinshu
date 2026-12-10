import { REPOSITORY_URL } from "#src/lib/site.ts";

/**
 * 県議会サイトの取得の設定。県のサイトに負担をかけないよう、
 * 間隔と1回あたりのページ数に上限を設ける。
 */

/** 起点のページ（定例会等の状況）。ここからリンクを辿り、ほかの URL は組み立てない。 */
export const SESSION_LIST_URL =
  "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/index.html";

/**
 * 1回の実行で取得するページの上限（一覧を含む）。会期1つで5ページほど
 * （会期のページ・会期日程・議案の一覧3つ）、会期は4つまで選ぶ。
 */
export const MAX_PAGES_PER_RUN = 24;

/** ページを取得する間隔（Workflow の step.sleep に渡す）。 */
export const FETCH_INTERVAL = "2 seconds";

/** 1ページの取得を待つ上限。 */
export const FETCH_TIMEOUT_MS = 15_000;

/**
 * 取得に使う User-Agent。HTTP のヘッダーには ASCII しか入らないので、
 * サイトの名前はリポジトリの名前で表し、連絡先としてリポジトリの URL を入れる。
 */
export const USER_AGENT = `${new URL(REPOSITORY_URL).pathname.split("/").at(-1)}/1.0 (+${REPOSITORY_URL})`;
