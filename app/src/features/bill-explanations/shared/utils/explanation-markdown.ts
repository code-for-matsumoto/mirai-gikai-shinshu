import type { PhrasingContent, RootContent, Table, TableCell } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";
import { toSafeHref } from "./safe-href.ts";

/*
 * 解説の本文（Markdown）を、画面に出せる要素だけの木にする。
 *
 * - サーバーで読み（loader）、できた木を画面に渡す。画面は木を React の要素にするだけで、
 *   HTML の文字列を差し込まない（dangerouslySetInnerHTML を使わない）
 * - 木に入れるのは、見出し・段落・箇条書き・引用・表・区切り線・コード・強調・リンク・改行だけ。
 *   生の HTML（<script> など）は、書いた文字のまま文として出す（React が文字として描く）
 * - リンクは、https・http・mailto と、サイトの中のパス（/glossary#kaketsu など）だけを通す。
 *   javascript: などのリンクは、リンクにせず文字だけを出す（safe-href.ts）
 * - 画像は出さない（ほかのサイトの画像を読み込まないため）。代わりの文字（alt）を出す
 * - 見出しは、ページの中の見出しの階層に合わせて h4（# と ##）と h5（### から）にする
 *
 * 読むのは mdast-util-from-markdown（CommonMark）と、表（GFM のテーブル）の拡張。
 * サーバーでだけ読むので、ブラウザに送るのは木だけになる。
 */

export type MarkdownInline =
  | { type: "text"; value: string }
  | { type: "strong"; children: MarkdownInline[] }
  | { type: "emphasis"; children: MarkdownInline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: MarkdownInline[] }
  | { type: "break" };

export type MarkdownTableAlign = "left" | "center" | "right" | null;

export type MarkdownBlock =
  | { type: "heading"; level: 4 | 5; children: MarkdownInline[] }
  | { type: "paragraph"; children: MarkdownInline[] }
  | {
      type: "list";
      ordered: boolean;
      start: number | null;
      items: MarkdownBlock[][];
    }
  | { type: "blockquote"; children: MarkdownBlock[] }
  | {
      type: "table";
      align: MarkdownTableAlign[];
      head: MarkdownInline[][];
      rows: MarkdownInline[][][];
    }
  | { type: "rule" }
  | { type: "code"; value: string };

/** 本文の長さの上限（文字）。これより長い本文は読まない（保存のときにも止める）。 */
export const MAX_EXPLANATION_BODY_LENGTH = 20_000;

/** 続く文字の要素を1つにまとめる（読み上げや比べるときに扱いやすくするため）。 */
function mergeText(items: MarkdownInline[]): MarkdownInline[] {
  const merged: MarkdownInline[] = [];
  for (const item of items) {
    const last = merged.at(-1);
    if (item.type === "text" && last?.type === "text") {
      merged[merged.length - 1] = {
        type: "text",
        value: last.value + item.value,
      };
    } else {
      merged.push(item);
    }
  }
  return merged;
}

function convertInlines(nodes: readonly PhrasingContent[]): MarkdownInline[] {
  return mergeText(nodes.flatMap(convertInline));
}

function convertInline(node: PhrasingContent): MarkdownInline[] {
  switch (node.type) {
    case "text":
      return [{ type: "text", value: node.value }];
    // 生の HTML は、書いた文字のまま出す。
    case "html":
      return [{ type: "text", value: node.value }];
    case "strong":
      return [{ type: "strong", children: convertInlines(node.children) }];
    case "emphasis":
      return [{ type: "emphasis", children: convertInlines(node.children) }];
    case "inlineCode":
      return [{ type: "code", value: node.value }];
    case "break":
      return [{ type: "break" }];
    case "link": {
      const children = convertInlines(node.children);
      const href = toSafeHref(node.url);
      return href === null ? children : [{ type: "link", href, children }];
    }
    // 画像は読み込まず、代わりの文字を出す。
    case "image":
      return node.alt ? [{ type: "text", value: node.alt }] : [];
    case "imageReference":
      return node.alt ? [{ type: "text", value: node.alt }] : [];
    // 参照の形のリンク（[文字][名前]）は、文字だけにする。
    case "linkReference":
      return convertInlines(node.children);
    default:
      return [];
  }
}

function convertTableCells(cells: readonly TableCell[]): MarkdownInline[][] {
  return cells.map((cell) => convertInlines(cell.children));
}

function convertTable(node: Table): MarkdownBlock {
  const [head, ...rows] = node.children;
  return {
    type: "table",
    align: (node.align ?? []).map((value) => value ?? null),
    head: head ? convertTableCells(head.children) : [],
    rows: rows.map((row) => convertTableCells(row.children)),
  };
}

function convertBlocks(nodes: readonly RootContent[]): MarkdownBlock[] {
  return nodes.flatMap(convertBlock);
}

function convertBlock(node: RootContent): MarkdownBlock[] {
  switch (node.type) {
    case "heading":
      return [
        {
          type: "heading",
          level: node.depth <= 2 ? 4 : 5,
          children: convertInlines(node.children),
        },
      ];
    case "paragraph":
      return [{ type: "paragraph", children: convertInlines(node.children) }];
    case "list":
      return [
        {
          type: "list",
          ordered: node.ordered === true,
          start:
            node.ordered && typeof node.start === "number" ? node.start : null,
          items: node.children.map((item) => convertBlocks(item.children)),
        },
      ];
    case "blockquote":
      return [{ type: "blockquote", children: convertBlocks(node.children) }];
    case "table":
      return [convertTable(node)];
    case "thematicBreak":
      return [{ type: "rule" }];
    case "code":
      return [{ type: "code", value: node.value }];
    // 生の HTML のかたまりは、書いた文字のまま段落にする。
    case "html":
      return [
        { type: "paragraph", children: [{ type: "text", value: node.value }] },
      ];
    default:
      return [];
  }
}

/** 解説の本文（Markdown）を、画面に出す要素の木にする。 */
export function parseExplanationMarkdown(markdown: string): MarkdownBlock[] {
  const tree = fromMarkdown(markdown.slice(0, MAX_EXPLANATION_BODY_LENGTH), {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  return convertBlocks(tree.children);
}

function inlinesToPlain(items: readonly MarkdownInline[]): string {
  return items
    .map((item) => {
      switch (item.type) {
        case "text":
        case "code":
          return item.value;
        case "break":
          return " ";
        default:
          return inlinesToPlain(item.children);
      }
    })
    .join("");
}

function blockToPlain(block: MarkdownBlock): string {
  switch (block.type) {
    case "heading":
    case "paragraph":
      return inlinesToPlain(block.children);
    case "list":
      return block.items.map(markdownBlocksToPlain).join("\n");
    case "blockquote":
      return markdownBlocksToPlain(block.children);
    case "table":
      return [block.head, ...block.rows]
        .map((row) => row.map(inlinesToPlain).join(" "))
        .join("\n");
    case "code":
      return block.value;
    case "rule":
      return "";
  }
}

/** 木から文字だけを取り出す（文字数を数えるのに使う）。 */
export function markdownBlocksToPlain(
  blocks: readonly MarkdownBlock[]
): string {
  return blocks
    .map(blockToPlain)
    .filter((text) => text.length > 0)
    .join("\n");
}
