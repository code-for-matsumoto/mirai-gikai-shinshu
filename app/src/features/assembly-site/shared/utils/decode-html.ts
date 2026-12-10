import { type ParseResult, parsed, unreadable } from "../types/parse-result.ts";

const CONTENT_TYPE_CHARSET = /charset\s*=\s*["']?([\w.:-]+)/i;
const META_CHARSET = /<meta\b[^>]*?charset\s*=\s*["']?\s*([\w.:-]+)/i;
/** `<meta charset>` を探す範囲（HTML の仕様では先頭の 1024 バイト）。 */
const SNIFF_BYTES = 2048;

/**
 * ページの文字コードを決める。HTTP の Content-Type、ページの `<meta>` の順に見て、
 * どちらにもなければ UTF-8 とする。
 */
export function detectCharset(
  bytes: Uint8Array,
  contentType: string | null
): string {
  const fromHeader = contentType
    ? CONTENT_TYPE_CHARSET.exec(contentType)
    : null;
  if (fromHeader) {
    return fromHeader[1].toLowerCase();
  }
  // 先頭は ASCII として読めば、<meta> の宣言を探せる。
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, SNIFF_BYTES));
  const fromMeta = META_CHARSET.exec(head);
  return fromMeta ? fromMeta[1].toLowerCase() : "utf-8";
}

/** 取得したバイト列を、ページの宣言に従って文字列にする。 */
export function decodeHtml(
  bytes: Uint8Array,
  contentType: string | null
): ParseResult<string> {
  const charset = detectCharset(bytes, contentType);
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    return unreadable(
      "unsupported_charset",
      charset,
      `文字コード「${charset}」を扱えない`
    );
  }
  return parsed(decoder.decode(bytes));
}
