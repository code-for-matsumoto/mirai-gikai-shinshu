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

/** 箇条書きの1項目。children は、1段だけ下げた箇条書き。 */
export type ChatAnswerListItem = { text: string; children: string[] };

/**
 * 答えのかたまり（画面に出す形）。地の文は、強調の「**」と出典の番号を含めたまま
 * （toChatInlineSegments で分ける）。
 */
export type ChatAnswerBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | {
      type: "list";
      ordered: boolean;
      start: number;
      items: ChatAnswerListItem[];
    };

const LIST_ITEM_PATTERN = /^([ \t]*)(?:[-・*•]|([0-9０-９]+)[.．)）])\s+(.*)$/;
const HEADING_PATTERN = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/;
const RULE_PATTERN = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;

/** 行の頭の字下げの幅（タブは4つの空白）。 */
function indentWidth(spaces: string): number {
  return spaces.replace(/\t/g, "    ").length;
}

/**
 * 答えを、見出し・段落・箇条書きに分ける（画面に出す形）。Markdown の一部だけを読む。
 * - 「#」で始まる行は見出し（大きさは分けず、太字の1行にする）
 * - 「- 」「・ 」「1. 」で始まる行は箇条書き。2つ以上の空白で字下げした項目は、
 *   1つ前の項目の下の箇条書き（1段まで）
 * - 空の行で段落を区切る。「---」の行は読み飛ばす
 * - 表・リンク・画像・HTML は読まない（文字のまま出す）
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
  // 直前の行が箇条書きの項目（か、その続き）だったか。
  let inList = false;
  // 「---」の行のあとは、同じ種類の箇条書きでも、新しい箇条書きにする。
  let breakList = false;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim() === "") {
      flush();
      continue;
    }
    if (RULE_PATTERN.test(line)) {
      flush();
      inList = false;
      breakList = true;
      continue;
    }
    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      flush();
      inList = false;
      if (heading[1] !== "") {
        blocks.push({ type: "heading", text: heading[1] });
      }
      continue;
    }
    const item = LIST_ITEM_PATTERN.exec(line);
    const previous = blocks.at(-1);
    if (item) {
      flush();
      const [, spaces, digits, body] = item;
      const content = body.trim();
      if (
        indentWidth(spaces) >= 2 &&
        previous?.type === "list" &&
        previous.items.length > 0
      ) {
        previous.items.at(-1)?.children.push(content);
      } else {
        const ordered = digits !== undefined;
        if (
          !breakList &&
          previous?.type === "list" &&
          previous.ordered === ordered
        ) {
          previous.items.push({ text: content, children: [] });
        } else {
          blocks.push({
            type: "list",
            ordered,
            start: ordered ? Number(digits.normalize("NFKC")) : 1,
            items: [{ text: content, children: [] }],
          });
        }
      }
      inList = true;
      breakList = false;
      continue;
    }
    // 字下げした続きの行は、直前の項目につなげる。
    if (
      inList &&
      paragraph.length === 0 &&
      /^[ \t]{2,}/.test(line) &&
      previous?.type === "list"
    ) {
      const last = previous.items.at(-1);
      if (last) {
        if (last.children.length > 0) {
          const index = last.children.length - 1;
          last.children[index] = `${last.children[index]} ${line.trim()}`;
        } else {
          last.text = `${last.text} ${line.trim()}`;
        }
        continue;
      }
    }
    inList = false;
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

/** 地の文の、強調と、そうでないところ。 */
export type ChatInlineSegment = { strong: boolean; text: string };

/**
 * 「**」で囲んだところを強調にする。閉じていない「**」（答えが届いている途中など）は、
 * そこから終わりまでを強調にする。「**」は文字として残さない。
 */
export function toChatInlineSegments(text: string): ChatInlineSegment[] {
  return text
    .split("**")
    .map((part, index) => ({ strong: index % 2 === 1, text: part }))
    .filter((segment) => segment.text !== "");
}
