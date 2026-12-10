/**
 * Atom 1.0（RFC 4287）のフィードの XML を組み立てる。依存を足さずに、
 * 決まった形の要素だけを書く。文字は、XML 1.0 で使えない文字（制御文字など）を
 * 取り除いてから、`&`・`<`・`>`・`"`・`'` を実体参照にする。
 */

export type AtomEntry = {
  /** 変わらない識別子（`tag:` URI）。 */
  id: string;
  title: string;
  /** 実際に更新した時刻（RFC 3339）。 */
  updated: string;
  /** 項目のページの絶対 URL。 */
  url: string;
  /** 要約（文字だけ。HTML は書かない）。 */
  summary: string;
};

export type AtomFeed = {
  id: string;
  title: string;
  subtitle: string;
  /** フィードの更新時刻。項目の updated の最も新しいもの（なければ fallbackUpdated）。 */
  fallbackUpdated: string;
  /** このフィードの絶対 URL（rel="self"）。 */
  selfUrl: string;
  /** サイトのトップの絶対 URL（rel="alternate"）。 */
  siteUrl: string;
  /** アイコンの絶対 URL。 */
  iconUrl: string;
  author: { name: string; uri: string };
  entries: AtomEntry[];
};

/**
 * XML 1.0 で使える文字か（XML 1.0 の Char）。タブ・改行・復帰を除く制御文字、
 * 対になっていないサロゲート、U+FFFE・U+FFFF は使えない。
 * 絵文字などの U+10000 以上の文字は使える。
 */
function isXmlChar(codePoint: number): boolean {
  return (
    codePoint === 0x9 ||
    codePoint === 0xa ||
    codePoint === 0xd ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

/** XML 1.0 で使えない文字を取り除く。 */
export function stripInvalidXmlChars(text: string): string {
  let result = "";
  // for...of は、サロゲートの対を1文字として読む（対になっていないものは、そのまま1つ）。
  for (const char of text) {
    if (isXmlChar(char.codePointAt(0) ?? 0)) {
      result += char;
    }
  }
  return result;
}

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** 要素の中身と属性の値に書ける形にする。 */
export function escapeXml(text: string): string {
  return stripInvalidXmlChars(text).replace(
    /[&<>"']/g,
    (char) => XML_ESCAPES[char]
  );
}

/**
 * 時刻を RFC 3339 の UTC（`2026-12-10T08:00:00Z`）にそろえる。
 * 読めない値は、フィードを壊さないよう fallback にする。
 */
export function toAtomTimestamp(value: string, fallback: string): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) {
    return fallback;
  }
  return new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function textElement(name: string, text: string, indent: string): string {
  return `${indent}<${name}>${escapeXml(text)}</${name}>`;
}

function linkElement(
  attributes: Record<string, string>,
  indent: string
): string {
  const rendered = Object.entries(attributes)
    .map(([name, value]) => `${name}="${escapeXml(value)}"`)
    .join(" ");
  return `${indent}<link ${rendered}/>`;
}

/** フィードの更新時刻。項目のうち最も新しい updated。項目がなければ fallback。 */
export function latestUpdated(
  entries: Pick<AtomEntry, "updated">[],
  fallback: string
): string {
  const normalizedFallback = toAtomTimestamp(fallback, "1970-01-01T00:00:00Z");
  if (entries.length === 0) {
    return normalizedFallback;
  }
  return entries
    .map((entry) => toAtomTimestamp(entry.updated, normalizedFallback))
    .reduce((latest, value) => (value > latest ? value : latest));
}

/** Atom のフィードの XML を返す。 */
export function renderAtomFeed(feed: AtomFeed): string {
  const fallback = toAtomTimestamp(
    feed.fallbackUpdated,
    "1970-01-01T00:00:00Z"
  );
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja">',
    textElement("id", feed.id, "  "),
    textElement("title", feed.title, "  "),
    textElement("subtitle", feed.subtitle, "  "),
    textElement("updated", latestUpdated(feed.entries, fallback), "  "),
    linkElement(
      { rel: "self", type: "application/atom+xml", href: feed.selfUrl },
      "  "
    ),
    linkElement(
      { rel: "alternate", type: "text/html", href: feed.siteUrl },
      "  "
    ),
    "  <author>",
    textElement("name", feed.author.name, "    "),
    textElement("uri", feed.author.uri, "    "),
    "  </author>",
    textElement("icon", feed.iconUrl, "  "),
  ];
  for (const entry of feed.entries) {
    lines.push(
      "  <entry>",
      textElement("id", entry.id, "    "),
      textElement("title", entry.title, "    "),
      textElement("updated", toAtomTimestamp(entry.updated, fallback), "    "),
      linkElement(
        { rel: "alternate", type: "text/html", href: entry.url },
        "    "
      ),
      textElement("summary", entry.summary, "    "),
      "  </entry>"
    );
  }
  lines.push("</feed>", "");
  return lines.join("\n");
}
