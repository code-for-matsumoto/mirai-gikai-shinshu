import { countChars } from "./eval-text.ts";

/*
 * Markdown で書いた本文の、読みやすさと形を数える関数。
 * 解説の本文のほか、AI チャットの答え（#36）にも使える。
 */

const HEADING_LINE = /^\s{0,3}#{1,6}\s+(.*)$/;
const TABLE_LINE = /^\s*\|/;
const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** 本文の見出し（`## ` など）の文字を、出てくる順に返す。 */
export function extractHeadings(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => HEADING_LINE.exec(line)?.[1]?.trim())
    .filter((heading): heading is string => heading !== undefined);
}

/**
 * 本文を文に分ける。見出しと表の行は文として数えない。箇条書きの印を外し、
 * 「。」「！」「？」と改行で区切る。2字に満たないかけらは捨てる。
 */
export function splitSentences(markdown: string): string[] {
  const lines = markdown
    .split(/\r?\n/)
    .filter((line) => !HEADING_LINE.test(line) && !TABLE_LINE.test(line))
    .map((line) => line.replace(LIST_MARKER, "").replace(/\*\*/g, ""));
  return lines
    .join("\n")
    .split(/[。！？!?\n]/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => countChars(sentence) >= 2);
}

/** 本文の字数（空白と、Markdown の見出し・強調・表・引用の記号を除く）。 */
export function countBodyChars(markdown: string): number {
  return countChars(
    markdown
      .split(/\r?\n/)
      .map((line) => line.replace(LIST_MARKER, ""))
      .join("\n")
      .replace(/[#*|>]/g, "")
  );
}

/** 文の長さ: 目安（limit）を超えた文の数と、いちばん長い文の字数。 */
export function measureSentenceLengths(
  markdown: string,
  limit: number
): { sentences: number; overLimit: number; longest: number } {
  const lengths = splitSentences(markdown).map(countChars);
  return {
    sentences: lengths.length,
    overLimit: lengths.filter((length) => length > limit).length,
    longest: lengths.reduce((max, length) => Math.max(max, length), 0),
  };
}

/**
 * 本文に書かない Markdown（HTML のタグ・画像・リンク・URL）の数。
 * 解説の本文は、リンクと画像を書かない決まり（出典の一覧はサイトが付ける）。
 */
export function countDisallowedMarkup(markdown: string): number {
  const patterns = [
    /<\/?[a-zA-Z][^>]*>/g,
    /!\[[^\]]*\]\(/g,
    /(?<!!)\[[^\]]*\]\(/g,
    /https?:\/\//g,
  ];
  return patterns.reduce(
    (count, pattern) => count + (markdown.match(pattern)?.length ?? 0),
    0
  );
}
