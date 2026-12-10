/**
 * 県議会サイトのページを読んだ結果。
 * 期待した見出しや表が見つからないときは、空を返さずに ok: false を返す。
 * 「0件だった」（ok: true で空の配列）と「形が変わって読めなかった」を区別するため。
 */
export const PARSE_ERROR_KINDS = [
  // 文字コードを TextDecoder が扱えない。
  "unsupported_charset",
  // ページの見出し（会期の名前など）が見つからないか、読めない。
  "heading_not_found",
  // 辿るはずのリンクが1つも見つからない。
  "links_not_found",
  // 期待した表が見つからない。
  "table_not_found",
  // 表の行を読めない（番号・日付の形が違う、など）。
  "unreadable_row",
  // 議決結果の語が、知っているものにない。
  "unknown_result",
] as const;
export type ParseErrorKind = (typeof PARSE_ERROR_KINDS)[number];

export type ParseError = {
  kind: ParseErrorKind;
  /** どこで読めなかったか（見出しや行の文字）。 */
  where: string;
  message: string;
};

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ParseError };

export function parsed<T>(value: T): ParseResult<T> {
  return { ok: true, value };
}

export function unreadable<T>(
  kind: ParseErrorKind,
  where: string,
  message: string
): ParseResult<T> {
  return { ok: false, error: { kind, where, message } };
}
