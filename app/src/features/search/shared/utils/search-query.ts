/*
 * 検索語の読み取り。検索のページ（/search?q=）で、利用者が入れた文字を、
 * DB で探す語の組にする。検索語は DB にもログにも残さない（読み取るだけ）。
 */

/** 検索のページ。 */
export const SEARCH_PATH = "/search";
/** 検索語のクエリの名前（`/search?q=予算`）。 */
export const SEARCH_QUERY_PARAM = "q";

/** 検索のページのリクエストか（ページの HTML も、画面の移動のときに読むデータも同じパス）。 */
export function isSearchPath(path: string): boolean {
  return path === SEARCH_PATH || path === `${SEARCH_PATH}/`;
}

/** 検索語の長さの上限（文字数）。長い文は、議案の件名を探すのに要らない。 */
export const SEARCH_QUERY_MAX_LENGTH = 50;
/** 空白で区切った語の数の上限。すべての語を含むものを探す。 */
export const SEARCH_TERMS_MAX = 5;

export type SearchQuery = {
  /** 画面の入力欄に戻す文字（前後の空白を除き、長さを切り詰めたもの）。 */
  text: string;
  /**
   * 探す語。語ごとに、表記の揺れ（全角・半角）を含めた候補の配列を持つ。
   * どれかの候補が当たれば、その語は当たったとする。すべての語が当たったものを返す。
   */
  terms: string[][];
};

// 制御文字は入力欄から入らないはずだが、URL を手で書けば入るので除く。
// biome-ignore lint/suspicious/noControlCharactersInRegex: 制御文字を取り除くための式
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

/** 半角の英数字を全角にする（県議会の件名は「第３号」「令和８年度」のように全角で書く）。 */
function toFullWidthAlphanumeric(value: string): string {
  return value.replace(/[0-9A-Za-z]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) + 0xfee0)
  );
}

/**
 * 1つの語の表記の候補。入れたまま・NFKC で半角にそろえたもの・英数字を全角にしたもの。
 * 「8年度」でも「８年度」でも、件名の「令和８年度」に当たるようにする。
 */
export function spellingVariants(term: string): string[] {
  const normalized = term.normalize("NFKC");
  return [...new Set([term, normalized, toFullWidthAlphanumeric(normalized)])];
}

/**
 * クエリの値（`?q=` は複数あれば最後のもの）を読む。空・空白だけなら null
 * （検索せず、入力をうながす）。長すぎる文字は切り詰め、語は先頭から5つまで使う。
 */
export function parseSearchQuery(
  raw: string | string[] | undefined
): SearchQuery | null {
  const value = Array.isArray(raw) ? raw.at(-1) : raw;
  if (typeof value !== "string") {
    return null;
  }
  const text = [...value.replace(CONTROL_CHARACTERS, " ").trim()]
    .slice(0, SEARCH_QUERY_MAX_LENGTH)
    .join("")
    .trim();
  // 全角の空白も区切りにする。
  const words = [...new Set(text.split(/[\s　]+/u))].filter(
    (word) => word !== ""
  );
  if (words.length === 0) {
    return null;
  }
  return {
    text,
    terms: words.slice(0, SEARCH_TERMS_MAX).map(spellingVariants),
  };
}
