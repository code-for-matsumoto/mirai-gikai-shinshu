/*
 * 答えの中の出典の番号（[出典1]）を読む。画面では、番号をサーバーが送った出典の一覧
 * （chat-stream.ts の ChatSourceLink）に結びつけてリンクにする。モデルが書いた URL は
 * リンクにしない（答えは文字として出す）。AI の評価でも、番号を確かめるのに使う。
 *
 * モデルには [出典1] の形で書かせる。全角のかっこ・数字や、[出典1、2] のように
 * まとめたものも読む。
 */

export type ChatAnswerSegment =
  | { type: "text"; text: string }
  | { type: "cite"; numbers: number[]; raw: string };

const CITATION_PATTERN =
  /[[［]出典\s*([0-9０-９]+(?:\s*[,，、・]\s*[0-9０-９]+)*)\s*[\]］]/g;

function toNumber(digits: string): number {
  return Number(digits.normalize("NFKC"));
}

/** 答えの文を、地の文と出典の番号に分ける。 */
export function splitChatAnswer(text: string): ChatAnswerSegment[] {
  const segments: ChatAnswerSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(CITATION_PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) {
      segments.push({ type: "text", text: text.slice(last, index) });
    }
    const numbers = match[1]
      .split(/[,，、・]/)
      .map((part) => toNumber(part.trim()));
    segments.push({ type: "cite", numbers, raw: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) {
    segments.push({ type: "text", text: text.slice(last) });
  }
  return segments;
}

/** 答えが示した出典の番号（重ねず、出てきた順）。 */
export function citedSourceNumbers(text: string): number[] {
  const numbers: number[] = [];
  for (const segment of splitChatAnswer(text)) {
    if (segment.type === "cite") {
      for (const number of segment.numbers) {
        if (!numbers.includes(number)) {
          numbers.push(number);
        }
      }
    }
  }
  return numbers;
}

/** 答えの段落と箇条書き。地の文は、出典の番号を含めたまま。 */
export type ChatAnswerBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

const LIST_ITEM_PATTERN = /^\s*(?:[-・*]|\d+[.．)）])\s+/;

/**
 * 答えを、段落と箇条書きに分ける（画面に出す形）。Markdown は読まない。
 * 「- 」「・ 」「1. 」で始まる行は箇条書き、空の行で段落を区切る。
 * 「**」や「#」は、文字のまま残さず取り除く（強調・見出しにはしない）。
 */
export function toChatAnswerBlocks(text: string): ChatAnswerBlock[] {
  const blocks: ChatAnswerBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", text: paragraph.join("\n") });
      paragraph = [];
    }
  };
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(/\*\*/g, "").replace(/^\s*#{1,6}\s+/, "");
    if (line.trim() === "") {
      flush();
      continue;
    }
    if (LIST_ITEM_PATTERN.test(line)) {
      flush();
      const item = line.replace(LIST_ITEM_PATTERN, "").trim();
      const previous = blocks.at(-1);
      if (previous?.type === "list") {
        previous.items.push(item);
      } else {
        blocks.push({ type: "list", items: [item] });
      }
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}
