import { describe, expect, it } from "vitest";
import {
  markdownBlocksToPlain,
  parseExplanationMarkdown,
} from "./explanation-markdown.ts";

const text = (value: string) => ({ type: "text", value });

describe("parseExplanationMarkdown", () => {
  it("見出し・段落・強調・リンクを木にする", () => {
    const blocks = parseExplanationMarkdown(
      "## 何が変わるか\n\n**県の施設**の使用料が変わります。[用語集](/glossary#kaketsu)も見てください。\n\n### 対象\n\n*すべての人*"
    );
    expect(blocks).toEqual([
      { type: "heading", level: 4, children: [text("何が変わるか")] },
      {
        type: "paragraph",
        children: [
          { type: "strong", children: [text("県の施設")] },
          text("の使用料が変わります。"),
          {
            type: "link",
            href: "/glossary#kaketsu",
            children: [text("用語集")],
          },
          text("も見てください。"),
        ],
      },
      { type: "heading", level: 5, children: [text("対象")] },
      {
        type: "paragraph",
        children: [{ type: "emphasis", children: [text("すべての人")] }],
      },
    ]);
  });

  it("箇条書き（番号つきも）と引用を木にする", () => {
    const blocks = parseExplanationMarkdown(
      "3. 一つ目\n4. 二つ目\n\n- あ\n- い\n\n> 引用です"
    );
    expect(blocks[0]).toMatchObject({ type: "list", ordered: true, start: 3 });
    expect(blocks[0]).toHaveProperty("items.length", 2);
    expect(blocks[1]).toMatchObject({
      type: "list",
      ordered: false,
      start: null,
    });
    expect(blocks[2]).toEqual({
      type: "blockquote",
      children: [{ type: "paragraph", children: [text("引用です")] }],
    });
  });

  it("表を木にする", () => {
    const blocks = parseExplanationMarkdown(
      "| 事業 | 金額 |\n|:--|--:|\n| 道路 | 1億円 |\n| 橋 | 2,000万円 |"
    );
    expect(blocks).toEqual([
      {
        type: "table",
        align: ["left", "right"],
        head: [[text("事業")], [text("金額")]],
        rows: [
          [[text("道路")], [text("1億円")]],
          [[text("橋")], [text("2,000万円")]],
        ],
      },
    ]);
  });

  it("生の HTML は要素にせず、書いた文字のまま文にする", () => {
    const blocks = parseExplanationMarkdown(
      '<script>alert(1)</script>\n\n文の中の <img src=x onerror="alert(1)"> も文字にする'
    );
    expect(blocks).toEqual([
      { type: "paragraph", children: [text("<script>alert(1)</script>")] },
      {
        type: "paragraph",
        children: [
          text('文の中の <img src=x onerror="alert(1)"> も文字にする'),
        ],
      },
    ]);
  });

  it("危ないリンクは、リンクにせず文字だけにする", () => {
    const blocks = parseExplanationMarkdown(
      "[押す](javascript:alert(1)) と [データ](data:text/html,x) と <javascript:alert(1)>"
    );
    expect(JSON.stringify(blocks)).not.toContain('"link"');
    expect(markdownBlocksToPlain(blocks)).toBe(
      "押す と データ と javascript:alert(1)"
    );
  });

  it("画像は読み込まず、代わりの文字を出す", () => {
    expect(
      parseExplanationMarkdown("![県庁の写真](https://example.com/a.png)")
    ).toEqual([{ type: "paragraph", children: [text("県庁の写真")] }]);
  });

  it("参照の形のリンクは、文字だけにする", () => {
    expect(
      parseExplanationMarkdown("[資料][1]\n\n[1]: javascript:alert(1)")
    ).toEqual([{ type: "paragraph", children: [text("資料")] }]);
  });
});

describe("markdownBlocksToPlain", () => {
  it("文字だけを取り出す", () => {
    expect(
      markdownBlocksToPlain(
        parseExplanationMarkdown("## 見出し\n\n本文の**強調**。\n\n- 一\n- 二")
      )
    ).toBe("見出し\n本文の強調。\n一\n二");
  });
});
