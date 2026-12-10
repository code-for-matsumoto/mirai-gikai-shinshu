import { describe, expect, it } from "vitest";
import {
  childElements,
  parseXml,
  textContent,
  type XmlElement,
} from "#src/test-utils/parse-xml.ts";
import {
  type AtomEntry,
  type AtomFeed,
  escapeXml,
  latestUpdated,
  renderAtomFeed,
  stripInvalidXmlChars,
  toAtomTimestamp,
} from "./atom-feed.ts";

const ATOM_NS = "http://www.w3.org/2005/Atom";

function feedOf(entries: AtomEntry[]): AtomFeed {
  return {
    id: "tag:example.org,2026:feed",
    title: "サイト 更新情報",
    subtitle: "説明",
    fallbackUpdated: "2026-12-08T00:00:00Z",
    selfUrl: "https://example.org/feed.xml",
    siteUrl: "https://example.org/",
    iconUrl: "https://example.org/icon.png",
    author: { name: "運営者", uri: "https://example.org/about" },
    entries,
  };
}

function entry(overrides: Partial<AtomEntry> = {}): AtomEntry {
  return {
    id: "tag:example.org,2026:entry/1",
    title: "件名",
    updated: "2026-12-10T08:00:00Z",
    url: "https://example.org/a",
    summary: "要約",
    ...overrides,
  };
}

function one(element: XmlElement, name: string): XmlElement {
  const found = childElements(element, name);
  expect(found, `<${name}> がちょうど1つある`).toHaveLength(1);
  return found[0];
}

describe("renderAtomFeed", () => {
  it("Atom の必須の要素（feed と entry の id・title・updated、author、self の link）がある", () => {
    const xml = renderAtomFeed(
      feedOf([
        entry(),
        entry({
          id: "tag:example.org,2026:entry/2",
          updated: "2026-12-09T00:00:00Z",
        }),
      ])
    );
    expect(xml.startsWith('<?xml version="1.0" encoding="utf-8"?>\n')).toBe(
      true
    );
    const feed = parseXml(xml);
    expect(feed.name).toBe("feed");
    expect(feed.attributes.xmlns).toBe(ATOM_NS);
    expect(textContent(one(feed, "id"))).toBe("tag:example.org,2026:feed");
    expect(textContent(one(feed, "title"))).toBe("サイト 更新情報");
    // フィードの updated は、項目のうち最も新しいもの。
    expect(textContent(one(feed, "updated"))).toBe("2026-12-10T08:00:00Z");
    expect(textContent(one(one(feed, "author"), "name"))).toBe("運営者");
    const links = childElements(feed, "link");
    expect(
      links.find((link) => link.attributes.rel === "self")?.attributes
    ).toEqual({
      rel: "self",
      type: "application/atom+xml",
      href: "https://example.org/feed.xml",
    });
    expect(
      links.find((link) => link.attributes.rel === "alternate")?.attributes.href
    ).toBe("https://example.org/");

    const entries = childElements(feed, "entry");
    expect(entries).toHaveLength(2);
    for (const item of entries) {
      expect(textContent(one(item, "id"))).toMatch(/^tag:/);
      expect(textContent(one(item, "title"))).toBe("件名");
      expect(textContent(one(item, "updated"))).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
      );
      expect(one(item, "link").attributes).toEqual({
        rel: "alternate",
        type: "text/html",
        href: "https://example.org/a",
      });
      expect(textContent(one(item, "summary"))).toBe("要約");
    }
  });

  it("件名・要約・URL に & < > \" ' や絵文字が入っても、妥当な XML になり、読み直すと元の文字に戻る", () => {
    const title = `議案 & 予算 <第1号> "改正" 'と' 🗳️ 👨‍👩‍👧`;
    const summary = "A&B<C>D\"E'F\n2行目 😀";
    const url = "https://example.org/a?x=1&y=<2>";
    const feed = parseXml(
      renderAtomFeed(feedOf([entry({ title, summary, url })]))
    );
    const item = one(feed, "entry");
    expect(textContent(one(item, "title"))).toBe(title);
    expect(textContent(one(item, "summary"))).toBe(summary);
    expect(one(item, "link").attributes.href).toBe(url);
  });

  it("制御文字・対になっていないサロゲート・U+FFFF を取り除いて、妥当な XML にする", () => {
    const title = "件\u0000名\u0008に\u001f制御￿文字\uD800と\uDC00";
    const feed = parseXml(renderAtomFeed(feedOf([entry({ title })])));
    expect(textContent(one(one(feed, "entry"), "title"))).toBe(
      "件名に制御文字と"
    );
  });

  it("項目がなければ、フィードの updated は fallbackUpdated にする（描いた時刻にしない）", () => {
    const feed = parseXml(renderAtomFeed(feedOf([])));
    expect(childElements(feed, "entry")).toHaveLength(0);
    expect(textContent(one(feed, "updated"))).toBe("2026-12-08T00:00:00Z");
  });

  it("同じ入力からは、いつ描いても同じ XML になる", () => {
    const input = feedOf([entry()]);
    expect(renderAtomFeed(input)).toBe(renderAtomFeed(input));
  });
});

describe("escapeXml", () => {
  it("5つの記号を実体参照にする", () => {
    expect(escapeXml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&apos;");
  });

  it("すでに実体参照の形の文字も、そのまま文字として扱う", () => {
    expect(escapeXml("&amp;")).toBe("&amp;amp;");
  });
});

describe("stripInvalidXmlChars", () => {
  it("タブ・改行・復帰と、絵文字（U+10000 以上）は残す", () => {
    expect(stripInvalidXmlChars("a\tb\nc\rd 😀")).toBe("a\tb\nc\rd 😀");
  });

  it("使えない文字を取り除く", () => {
    expect(stripInvalidXmlChars("\u0001a￾b\uDFFFc")).toBe("abc");
  });
});

describe("toAtomTimestamp", () => {
  it("DB の時刻を、そのまま RFC 3339 の UTC にする", () => {
    expect(toAtomTimestamp("2026-12-10T08:00:00Z", "x")).toBe(
      "2026-12-10T08:00:00Z"
    );
  });

  it("ミリ秒を落とし、時差つきの時刻は UTC にする", () => {
    expect(toAtomTimestamp("2026-12-10T17:00:00.123+09:00", "x")).toBe(
      "2026-12-10T08:00:00Z"
    );
  });

  it("読めない値は fallback にする", () => {
    expect(toAtomTimestamp("きのう", "2026-12-08T00:00:00Z")).toBe(
      "2026-12-08T00:00:00Z"
    );
  });
});

describe("latestUpdated", () => {
  it("最も新しい時刻を返す", () => {
    expect(
      latestUpdated(
        [
          { updated: "2026-12-01T00:00:00Z" },
          { updated: "2026-12-10T08:00:00Z" },
          { updated: "2026-12-05T00:00:00Z" },
        ],
        "2026-12-08T00:00:00Z"
      )
    ).toBe("2026-12-10T08:00:00Z");
  });

  it("項目が fallback より古くても、項目の時刻を返す", () => {
    expect(
      latestUpdated(
        [{ updated: "2026-12-05T01:00:00Z" }],
        "2026-12-08T00:00:00Z"
      )
    ).toBe("2026-12-05T01:00:00Z");
  });
});
