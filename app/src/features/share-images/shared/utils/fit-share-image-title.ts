/*
 * 共有用の画像に入れる件名の、文字の大きさと改行を決める。
 *
 * 件名は 60 文字を超えるものがある。短い件名は大きく、長い件名は小さくし、
 * いちばん小さくしても入りきらないときは、末尾を「…」で省略する。
 * 改行の位置もここで決め、画像には決めた行をそのまま並べる
 * （画像を作る環境のフォントの違いで、行数が変わらないようにする）。
 *
 * 文字の幅は、フォントを読まずに見積もる。全角の文字（漢字・かな・全角の
 * 数字と括弧）は 1 字分、半角の英数字は 0.6〜0.95 字分（実際より広め）とする。
 */

export type ShareImageTitleRule = {
  /** 文字の大きさ（px）。 */
  fontSize: number;
  /** この大きさで使ってよい行数。 */
  maxLines: number;
};

/**
 * 大きい順に試し、行数に収まった最初の規則を使う。
 * 行の高さ（share-image-template.ts の TITLE_LINE_HEIGHT）と合わせて、
 * どの規則でも件名の欄（高さ 280px）に収まるようにしてある。
 */
export const SHARE_IMAGE_TITLE_RULES: readonly ShareImageTitleRule[] = [
  { fontSize: 64, maxLines: 2 },
  { fontSize: 56, maxLines: 3 },
  { fontSize: 48, maxLines: 4 },
  { fontSize: 42, maxLines: 5 },
];

/** 件名の欄の幅（px）。 */
export const SHARE_IMAGE_TITLE_WIDTH = 992;

export const ELLIPSIS = "…";

/** 行の頭に来てはいけない文字（閉じ括弧・句読点など）。 */
const NO_LINE_START = new Set([
  ..."、。，．,.・：；:;？！?!）」』】〕〉》］｝)]}ー〜ゝゞ々",
]);

/** 行の末尾に来てはいけない文字（開き括弧）。 */
const NO_LINE_END = new Set([..."（「『【〔〈《［｛([{"]);

export type FittedShareImageTitle = {
  fontSize: number;
  lines: string[];
  /** 末尾を省略したか。 */
  truncated: boolean;
};

/** 1文字の幅（全角を 1 とする）。半角の文字は、太字で実際より少し広めに見積もる。 */
export function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code === 0x20) {
    return 0.3;
  }
  if (/^[MWmw@%&]$/.test(char)) {
    return 0.95;
  }
  if (/^[A-Z0-9#$]$/.test(char)) {
    return 0.72;
  }
  if (code < 0x2000) {
    return 0.6;
  }
  // 半角のカタカナ。
  if (code >= 0xff61 && code <= 0xff9f) {
    return 0.6;
  }
  return 1;
}

function textWidth(chars: readonly string[]): number {
  return chars.reduce((sum, char) => sum + charWidth(char), 0);
}

/** 改行やタブ、続いた空白を1つの空白にし、前後の空白を除く。 */
export function normalizeTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim();
}

/**
 * 1行に入る幅（全角の文字の数）で、件名を行に分ける。
 * 閉じ括弧や句読点が行の頭に来るときは、前の行の最後の文字を一緒に送る。
 * 開き括弧が行の末尾に残るときは、次の行へ送る。
 */
export function wrapTitle(title: string, lineWidth: number): string[] {
  const lines: string[][] = [];
  let current: string[] = [];
  for (const char of Array.from(normalizeTitle(title))) {
    if (current.length > 0 && textWidth([...current, char]) > lineWidth) {
      const next: string[] = [];
      // 行の頭に来てはいけない文字は、前の行の最後の文字と一緒に送る。
      while (
        current.length > 1 &&
        NO_LINE_START.has(next[0] ?? char) &&
        textWidth([...next, char]) < lineWidth
      ) {
        next.unshift(current.pop() as string);
      }
      // 開き括弧は、行の末尾に残さない。
      while (current.length > 1 && NO_LINE_END.has(current.at(-1) as string)) {
        next.unshift(current.pop() as string);
      }
      lines.push(current);
      current = next;
    }
    if (current.length === 0 && char === " ") {
      continue;
    }
    current.push(char);
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.map((line) => line.join("").trimEnd());
}

/** 行の末尾を削って「…」を付け、幅に収める。 */
function truncateLine(line: string, lineWidth: number): string {
  const chars = Array.from(line);
  const ellipsisWidth = charWidth(ELLIPSIS);
  while (chars.length > 0 && textWidth(chars) + ellipsisWidth > lineWidth) {
    chars.pop();
  }
  // 「…」の前に、句読点・空白・開き括弧を残さない。
  while (
    chars.length > 0 &&
    /[、。，．,.・\s（「『【〔〈《［｛([{]/.test(chars.at(-1) as string)
  ) {
    chars.pop();
  }
  return `${chars.join("")}${ELLIPSIS}`;
}

/**
 * 件名の文字の大きさと行を決める。
 * 規則を大きい順に試し、行数に収まった最初のものを使う。
 * どれにも収まらなければ、最後の（いちばん小さい）規則の行数で切り、
 * 最後の行の末尾を「…」にする。
 */
export function fitShareImageTitle(
  title: string,
  rules: readonly ShareImageTitleRule[] = SHARE_IMAGE_TITLE_RULES,
  width: number = SHARE_IMAGE_TITLE_WIDTH
): FittedShareImageTitle {
  const last = rules.at(-1);
  if (!last) {
    throw new Error("件名の規則が1つもない");
  }
  for (const rule of rules) {
    const lines = wrapTitle(title, width / rule.fontSize);
    if (lines.length <= rule.maxLines) {
      return { fontSize: rule.fontSize, lines, truncated: false };
    }
  }
  const lineWidth = width / last.fontSize;
  const lines = wrapTitle(title, lineWidth).slice(0, last.maxLines);
  lines[lines.length - 1] = truncateLine(lines.at(-1) as string, lineWidth);
  return { fontSize: last.fontSize, lines, truncated: true };
}
