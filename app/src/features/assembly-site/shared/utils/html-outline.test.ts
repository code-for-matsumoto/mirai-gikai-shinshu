import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  normalizeSpace,
  type OutlineCell,
  parseHtmlOutline,
  resolveLink,
  toTableGrid,
} from "./html-outline.ts";

describe("decodeEntities", () => {
  it("名前と番号の文字参照を戻す", () => {
    expect(decodeEntities("A&amp;B&nbsp;&lt;&#20250;&#x8B70;&gt;")).toBe(
      "A&B <会議>"
    );
  });

  it("知らない参照はそのまま残す", () => {
    expect(decodeEntities("&unknown; &#0;")).toBe("&unknown; &#0;");
  });
});

describe("normalizeSpace", () => {
  it("改行・ノーブレークスペース・全角の空白をまとめる", () => {
    expect(normalizeSpace("\n 議第1号 　 件名 \n")).toBe("議第1号 件名");
  });
});

describe("parseHtmlOutline", () => {
  it("見出し・文・リンクを、出てくる順に返す", () => {
    const items = parseHtmlOutline(
      '<h1>令和8年<br>11月定例会</h1><p>本文<a href="/a.html">知事提出議案</a></p>'
    );
    expect(items).toEqual([
      { type: "heading", level: 1, text: "令和8年 11月定例会" },
      { type: "link", href: "/a.html", text: "知事提出議案" },
      { type: "text", text: "本文知事提出議案" },
    ]);
  });

  it("表を、行とセルに分ける。セルの中の段落は空白にする", () => {
    const table = parseHtmlOutline(
      "<table><tr><th>番号</th><th><p>件名</p></th></tr>" +
        '<tr><td><p>議第1号</p></td><td><a href="#a1">意見書（案）</a></td></tr></table>'
    ).find((item) => item.type === "table");
    expect(table).toEqual({
      type: "table",
      rows: [
        [
          { text: "番号", header: true, links: [] },
          { text: "件名", header: true, links: [] },
        ],
        [
          { text: "議第1号", header: false, links: [] },
          {
            text: "意見書（案）",
            header: false,
            links: [{ href: "#a1", text: "意見書（案）" }],
          },
        ],
      ],
    });
  });

  it("閉じタグのない行やセルも読む", () => {
    const [table] = parseHtmlOutline(
      "<table><tr><td>第1号<td>予算案<tr><td>第2号<td>条例案</table>"
    );
    expect(
      table.type === "table" &&
        table.rows.map((row) => row.map((cell) => cell.text))
    ).toEqual([
      ["第1号", "予算案"],
      ["第2号", "条例案"],
    ]);
  });

  it("表の見出し（caption）の中の見出しと文は、表の前に出す", () => {
    const items = parseHtmlOutline(
      "<table><caption><h2>会期日程</h2>予定</caption><tr><td>11月26日</td></tr></table>"
    );
    expect(items.map((item) => item.type)).toEqual([
      "heading",
      "text",
      "table",
    ]);
  });

  it("script・style・コメントの中身を読まない", () => {
    const items = parseHtmlOutline(
      '<script>var a = "<h1>x</h1>";</script><style>h1{}</style><!-- <h1>y</h1> --><h1>z</h1>'
    );
    expect(items).toEqual([{ type: "heading", level: 1, text: "z" }]);
  });

  it("リストの項目の中の文に listItem を付ける（項目の中の段落も）", () => {
    const items = parseHtmlOutline(
      "<h4>見出し</h4><ul><li>一つ目</li><li><p>二つ目</p></li></ul><p>後ろの文</p>"
    );
    expect(items).toEqual([
      { type: "heading", level: 4, text: "見出し" },
      { type: "text", text: "一つ目", listItem: true },
      { type: "text", text: "二つ目", listItem: true },
      { type: "text", text: "後ろの文" },
    ]);
  });
});

describe("resolveLink", () => {
  const page = "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/index.html";

  it("ページの URL を基準に絶対 URL にし、# 以降を落とす", () => {
    expect(resolveLink("/gikai/a/b.html#top", page)).toBe(
      "https://www.pref.nagano.lg.jp/gikai/a/b.html"
    );
    expect(resolveLink("houkoku/r811/index.html", page)).toBe(
      "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r811/index.html"
    );
  });

  it("http(s) 以外は null", () => {
    expect(resolveLink("mailto:a@example.com", page)).toBeNull();
    expect(resolveLink("javascript:void(0)", page)).toBeNull();
  });
});

describe("parseHtmlOutline: 名簿の表", () => {
  it("rowspan・colspan が 2 以上のときだけ、セルに持たせる", () => {
    const table = parseHtmlOutline(
      '<table><tr><td rowspan="2">長野市</td><td colspan="1">11</td><td colspan="2">埋橋</td></tr></table>'
    ).find((item) => item.type === "table");
    expect(table).toEqual({
      type: "table",
      rows: [
        [
          { text: "長野市", header: false, links: [], rowSpan: 2 },
          { text: "11", header: false, links: [] },
          { text: "埋橋", header: false, links: [], colSpan: 2 },
        ],
      ],
    });
  });

  it("姓と名の間をあける span（space_lft）を、空白にする", () => {
    expect(
      parseHtmlOutline('<p>うずはし<span class="space_lft1">し</span>げと</p>')
    ).toEqual([{ type: "text", text: "うずはし しげと" }]);
  });
});

describe("toTableGrid", () => {
  function cell(text: string, spans: Partial<OutlineCell> = {}): OutlineCell {
    return { text, header: false, links: [], ...spans };
  }

  it("rowspan・colspan を広げ、広がった先にも同じセルを入れる", () => {
    const district = cell("長野市", { rowSpan: 2 });
    const wide = cell("見出し", { colSpan: 2 });
    const grid = toTableGrid([
      [wide, cell("x")],
      [district, cell("埋橋"), cell("改革信")],
      [cell("風間"), cell("自民党")],
    ]);
    expect(grid.map((row) => row.map((entry) => entry?.text))).toEqual([
      ["見出し", "見出し", "x"],
      ["長野市", "埋橋", "改革信"],
      ["長野市", "風間", "自民党"],
    ]);
    expect(grid[1][0]).toBe(grid[2][0]);
  });

  it("表の行数を超える rowspan は、表の終わりで打ち切る", () => {
    const grid = toTableGrid([[cell("a", { rowSpan: 5 }), cell("b")]]);
    expect(grid).toHaveLength(1);
    expect(grid[0].map((entry) => entry?.text)).toEqual(["a", "b"]);
  });
});
