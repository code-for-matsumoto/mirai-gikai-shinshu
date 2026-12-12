import { describe, expect, it } from "vitest";
import {
  citedSourceNumbers,
  splitChatAnswer,
  toChatAnswerBlocks,
  toChatInlineSegments,
  chatLinkHosts,
  resolveChatLink,
  splitChatLinks,
} from "./chat-citations.ts";

describe("splitChatAnswer", () => {
  it("[出典N] を番号にし、地の文はそのまま残す", () => {
    expect(splitChatAnswer("手数料は300円です[出典2]。")).toEqual([
      { type: "text", text: "手数料は300円です" },
      { type: "cite", numbers: [2], raw: "[出典2]" },
      { type: "text", text: "。" },
    ]);
  });

  it("全角のかっこ・数字や、まとめた番号も読む", () => {
    expect(
      splitChatAnswer("［出典１］と[出典2、3]と[出典 4・5]").flatMap(
        (segment) => (segment.type === "cite" ? [segment.numbers] : [])
      )
    ).toEqual([[1], [2, 3], [4, 5]]);
  });

  it("出典の形でないかっこは、地の文のまま", () => {
    expect(splitChatAnswer("[注1] と [出典] と <a href=x>")).toEqual([
      { type: "text", text: "[注1] と [出典] と <a href=x>" },
    ]);
  });
});

describe("citedSourceNumbers", () => {
  it("示した番号を、重ねず、出てきた順に返す", () => {
    expect(citedSourceNumbers("a[出典3]b[出典1][出典3]c[出典1、2]")).toEqual([
      3, 1, 2,
    ]);
  });
});

describe("toChatAnswerBlocks", () => {
  it("見出し・段落・番号つきと番号なしの箇条書きに分ける", () => {
    expect(
      toChatAnswerBlocks(
        "## 見出し\n**大事**なことです。\n続きです。\n\n- 1つめ\n・ 2つめ\n\n1. 番号1\n2. 番号2\nあとの段落"
      )
    ).toEqual([
      { type: "heading", text: "見出し" },
      { type: "paragraph", text: "**大事**なことです。\n続きです。" },
      {
        type: "list",
        ordered: false,
        start: 1,
        items: [
          { text: "1つめ", children: [] },
          { text: "2つめ", children: [] },
        ],
      },
      {
        type: "list",
        ordered: true,
        start: 1,
        items: [
          { text: "番号1", children: [] },
          { text: "番号2", children: [] },
        ],
      },
      { type: "paragraph", text: "あとの段落" },
    ]);
  });

  it("字下げした項目は、1つ前の項目の下に入れる。空の行をはさんでも同じ箇条書きにする", () => {
    expect(
      toChatAnswerBlocks(
        "1. **法案A**\n   - 中身A\n\n2. **法案B**\n   - 中身B\n     続き\n---\n3. 三つめ"
      )
    ).toEqual([
      {
        type: "list",
        ordered: true,
        start: 1,
        items: [
          { text: "**法案A**", children: ["中身A"] },
          { text: "**法案B**", children: ["中身B 続き"] },
        ],
      },
      {
        type: "list",
        ordered: true,
        start: 3,
        items: [{ text: "三つめ", children: [] }],
      },
    ]);
  });

  it("HTML は文字のまま残す（画面は文字として出す）", () => {
    expect(toChatAnswerBlocks("<script>x</script>")).toEqual([
      { type: "paragraph", text: "<script>x</script>" },
    ]);
  });
});

describe("toChatInlineSegments", () => {
  it("「**」で囲んだところを強調にし、閉じていなければ終わりまで強調にする", () => {
    expect(toChatInlineSegments("人口は**約193万人**です")).toEqual([
      { strong: false, text: "人口は" },
      { strong: true, text: "約193万人" },
      { strong: false, text: "です" },
    ]);
    expect(toChatInlineSegments("途中**まで")).toEqual([
      { strong: false, text: "途中" },
      { strong: true, text: "まで" },
    ]);
  });
});

describe("splitChatLinks", () => {
  it("Markdown のリンクと、そのまま書かれた URL を分ける", () => {
    expect(
      splitChatLinks(
        "詳しくは[長野県のページ](https://www.pref.nagano.lg.jp/a.html)と https://example.com/b。"
      )
    ).toEqual([
      { type: "text", text: "詳しくは" },
      {
        type: "link",
        text: "長野県のページ",
        href: "https://www.pref.nagano.lg.jp/a.html",
      },
      { type: "text", text: "と " },
      {
        type: "link",
        text: "https://example.com/b",
        href: "https://example.com/b",
      },
      { type: "text", text: "。" },
    ]);
  });
});

describe("resolveChatLink", () => {
  const hosts = chatLinkHosts([
    "https://www.pref.nagano.lg.jp/tokei/index.html",
    "/sessions/2026-11-regular",
  ]);

  it("検索の結果にあったサイトと、このサイトの中のパスだけをリンクにする", () => {
    expect(
      resolveChatLink("https://www.pref.nagano.lg.jp/other.html", hosts)
    ).toBe("https://www.pref.nagano.lg.jp/other.html");
    expect(resolveChatLink("https://pref.nagano.lg.jp/", hosts)).toBe(
      "https://pref.nagano.lg.jp/"
    );
    expect(resolveChatLink("/sessions/2026-11-regular", hosts)).toBe(
      "/sessions/2026-11-regular"
    );
    expect(resolveChatLink("https://evil.example.com/", hosts)).toBeNull();
    expect(resolveChatLink("//evil.example.com/", hosts)).toBeNull();
    expect(resolveChatLink("javascript:alert(1)", hosts)).toBeNull();
  });
});
