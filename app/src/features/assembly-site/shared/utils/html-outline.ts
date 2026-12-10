/**
 * HTML を、見出し・文・リンク・表の並びに直す、小さな読み取り器。
 * DOM を組み立てず、タグと文字を前から1回なめるだけにする
 * （Cloudflare Workers の CPU 時間の上限が厳しいため）。
 * 壊れた HTML でも止まらず、読めたところまでを返す。
 */

export type OutlineLink = { href: string; text: string };

export type OutlineCell = {
  text: string;
  /** `<th>` のセル。 */
  header: boolean;
  links: OutlineLink[];
  /** 縦につなげた行の数（rowspan）。1 のときは持たない。 */
  rowSpan?: number;
  /** 横につなげた列の数（colspan）。1 のときは持たない。 */
  colSpan?: number;
};

export type OutlineItem =
  | { type: "heading"; level: number; text: string }
  /** listItem は、リストの項目（`<li>`）の中の文。発言通告の質問の項目を読むのに使う。 */
  | { type: "text"; text: string; listItem?: true }
  | { type: "link"; href: string; text: string }
  | { type: "table"; rows: OutlineCell[][] };

/** 中身ごと読み飛ばす要素。 */
const SKIPPED_ELEMENTS =
  /<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi;
const COMMENT = /<!--[\s\S]*?-->/g;
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const ROWSPAN = /\browspan\s*=\s*["']?\s*(\d+)/i;
const COLSPAN = /\bcolspan\s*=\s*["']?\s*(\d+)/i;
/**
 * 県議会サイトが、氏名の姓と名の間（ふりがなを含む）をあけるのに使う
 * `<span class="space_lft1">`。文字としての空白がないので、ここで空白を補う。
 */
const GAP_SPAN = /\bclass\s*=\s*["'][^"']*\bspace_lft\d*\b/i;

/** rowspan・colspan の値。読めないか 1 以下なら undefined（1 とみなす）。 */
function spanOf(pattern: RegExp, attributes: string): number | undefined {
  const match = pattern.exec(attributes);
  const value = match ? Number(match[1]) : 1;
  return value > 1 && value <= 1000 ? value : undefined;
}

/** 文の区切りになる要素。 */
const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "caption",
  "dd",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "hr",
  "legend",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "tbody",
  "tfoot",
  "thead",
  "tr",
  "ul",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
};

/** 文字参照を戻す。知らない名前の参照はそのまま残す。 */
export function decodeEntities(text: string): string {
  if (!text.includes("&")) {
    return text;
  }
  return text.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g,
    (whole, body: string) => {
      if (body[0] === "#") {
        const code =
          body[1] === "x" || body[1] === "X"
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10);
        return code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
    }
  );
}

/** 空白（改行・ノーブレークスペース・全角の空白を含む）を1つにまとめ、前後を落とす。 */
export function normalizeSpace(text: string): string {
  return text.replace(/[\s 　]+/g, " ").trim();
}

type TableState = {
  rows: OutlineCell[][];
  row: OutlineCell[] | null;
  cell: {
    text: string;
    header: boolean;
    links: OutlineLink[];
    rowSpan?: number;
    colSpan?: number;
  } | null;
};

export function parseHtmlOutline(html: string): OutlineItem[] {
  const source = html.replace(COMMENT, "").replace(SKIPPED_ELEMENTS, "");
  const items: OutlineItem[] = [];
  const tables: TableState[] = [];
  let block = "";
  let headingLevel: number | null = null;
  // いま `<li>` の中にいるか（入れ子の数）。閉じタグのない `<li>` は数えたままになる。
  let listItemDepth = 0;
  let link: { href: string; text: string } | null = null;

  const currentCell = () => tables.at(-1)?.cell ?? null;

  const appendText = (text: string) => {
    if (link) {
      link.text += text;
    }
    const cell = currentCell();
    if (cell) {
      cell.text += text;
    } else {
      block += text;
    }
  };

  const flushBlock = () => {
    const text = normalizeSpace(block);
    block = "";
    if (text.length === 0) {
      return;
    }
    if (headingLevel !== null) {
      items.push({ type: "heading", level: headingLevel, text });
    } else if (listItemDepth > 0) {
      items.push({ type: "text", text, listItem: true });
    } else {
      items.push({ type: "text", text });
    }
  };

  const closeCell = (table: TableState) => {
    if (!table.cell) {
      return;
    }
    if (!table.row) {
      table.row = [];
    }
    const { rowSpan, colSpan } = table.cell;
    table.row.push({
      text: normalizeSpace(table.cell.text),
      header: table.cell.header,
      links: table.cell.links,
      ...(rowSpan && { rowSpan }),
      ...(colSpan && { colSpan }),
    });
    table.cell = null;
  };

  const closeRow = (table: TableState) => {
    closeCell(table);
    if (table.row) {
      table.rows.push(table.row);
      table.row = null;
    }
  };

  TAG.lastIndex = 0;
  let position = 0;
  for (let match = TAG.exec(source); match; match = TAG.exec(source)) {
    if (match.index > position) {
      appendText(decodeEntities(source.slice(position, match.index)));
    }
    position = TAG.lastIndex;

    const closing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const table = tables.at(-1);

    if (tag === "br") {
      appendText(" ");
      continue;
    }

    if (tag === "span") {
      if (!closing && GAP_SPAN.test(match[3])) {
        appendText(" ");
      }
      continue;
    }

    if (tag === "a") {
      if (closing) {
        if (link) {
          const finished = { href: link.href, text: normalizeSpace(link.text) };
          link = null;
          const cell = currentCell();
          if (cell) {
            cell.links.push(finished);
          }
          items.push({ type: "link", ...finished });
        }
      } else {
        const href = HREF.exec(match[3]);
        const value = href ? (href[1] ?? href[2] ?? href[3]) : undefined;
        link = value ? { href: decodeEntities(value), text: "" } : null;
      }
      continue;
    }

    if (/^h[1-6]$/.test(tag)) {
      if (currentCell()) {
        appendText(" ");
        continue;
      }
      flushBlock();
      headingLevel = closing ? null : Number(tag[1]);
      continue;
    }

    if (tag === "table") {
      if (closing) {
        if (table) {
          closeRow(table);
          tables.pop();
          flushBlock();
          items.push({ type: "table", rows: table.rows });
        }
      } else {
        if (currentCell()) {
          // 表の中の表は、外側のセルの文字として扱わず、別の表にする。
          appendText(" ");
        } else {
          flushBlock();
        }
        tables.push({ rows: [], row: null, cell: null });
      }
      continue;
    }

    if (table && (tag === "tr" || tag === "td" || tag === "th")) {
      if (tag === "tr") {
        closeRow(table);
        if (!closing) {
          table.row = [];
        }
      } else if (closing) {
        closeCell(table);
      } else {
        closeCell(table);
        if (!table.row) {
          table.row = [];
        }
        table.cell = {
          text: "",
          header: tag === "th",
          links: [],
          rowSpan: spanOf(ROWSPAN, match[3]),
          colSpan: spanOf(COLSPAN, match[3]),
        };
      }
      continue;
    }

    if (BLOCK_TAGS.has(tag)) {
      if (currentCell()) {
        appendText(" ");
      } else if (headingLevel === null) {
        flushBlock();
      }
      // 区切りの前の文を出してから、リストの項目の中かどうかを切り替える。
      if (tag === "li") {
        listItemDepth = closing
          ? Math.max(0, listItemDepth - 1)
          : listItemDepth + 1;
      }
    }
  }
  if (position < source.length) {
    appendText(decodeEntities(source.slice(position)));
  }
  flushBlock();
  for (const table of tables.reverse()) {
    closeRow(table);
    items.push({ type: "table", rows: table.rows });
  }
  return items;
}

/** ページの中のリンクを、ページの URL を基準に絶対 URL にする。読めなければ null。 */
export function resolveLink(href: string, pageUrl: string): string | null {
  try {
    const url = new URL(href, pageUrl);
    url.hash = "";
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

/**
 * 表の行を、rowspan・colspan を広げた格子にする。つないだセルは、広がった先の
 * 位置にも同じオブジェクトが入る（同じセルかどうかは === で見分けられる）。
 * 行の長さはそろえない（足りない位置は undefined）。
 */
export function toTableGrid(
  rows: OutlineCell[][]
): (OutlineCell | undefined)[][] {
  const grid: (OutlineCell | undefined)[][] = rows.map(() => []);
  rows.forEach((row, rowIndex) => {
    let column = 0;
    for (const cell of row) {
      while (grid[rowIndex][column] !== undefined) {
        column += 1;
      }
      const rowSpan = cell.rowSpan ?? 1;
      const colSpan = cell.colSpan ?? 1;
      // 表の行数を超える rowspan は、表の終わりで打ち切る。
      for (
        let down = 0;
        down < rowSpan && rowIndex + down < rows.length;
        down += 1
      ) {
        for (let across = 0; across < colSpan; across += 1) {
          grid[rowIndex + down][column + across] = cell;
        }
      }
      column += colSpan;
    }
  });
  return grid;
}
