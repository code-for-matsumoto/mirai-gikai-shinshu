import { describe, expect, it } from "vitest";
import {
  citedSourceNumbers,
  splitChatAnswer,
  toChatAnswerBlocks,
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
  it("空の行で段落を分け、「- 」「・ 」「1. 」の行を箇条書きにする", () => {
    expect(
      toChatAnswerBlocks(
        "## 見出し\n**大事**なことです。\n続きです。\n\n- 1つめ\n・ 2つめ\n1. 3つめ\nあとの段落"
      )
    ).toEqual([
      { type: "paragraph", text: "見出し\n大事なことです。\n続きです。" },
      { type: "list", items: ["1つめ", "2つめ", "3つめ"] },
      { type: "paragraph", text: "あとの段落" },
    ]);
  });

  it("HTML は文字のまま残す（画面は文字として出す）", () => {
    expect(toChatAnswerBlocks("<script>x</script>")).toEqual([
      { type: "paragraph", text: "<script>x</script>" },
    ]);
  });
});
