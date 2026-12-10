import { describe, expect, it } from "vitest";
import type { PolicyDocument } from "../types/policy-document.ts";
import { collectPolicyBlocks, findTentativeBlocks } from "./policy-blocks.ts";

const document: PolicyDocument = {
  path: "/terms",
  title: "テスト",
  description: "テスト用の文面",
  summary: "テスト",
  lead: [{ type: "paragraph", text: "要約" }],
  sections: [
    {
      id: "a",
      heading: "節A",
      blocks: [{ type: "paragraph", text: "決まったこと" }],
      subsections: [
        {
          heading: "小節",
          blocks: [
            { type: "list", items: ["1つめ", "2つめ"], tentative: true },
          ],
        },
      ],
    },
    {
      id: "b",
      heading: "節B",
      blocks: [
        { type: "paragraph", text: "決まっていないこと", tentative: true },
      ],
    },
  ],
};

describe("collectPolicyBlocks", () => {
  it("要約・節・小さな節のかたまりを、出てくる順に返す", () => {
    expect(
      collectPolicyBlocks(document).map((block) =>
        block.type === "paragraph" ? block.text : block.items.join("/")
      )
    ).toEqual(["要約", "決まったこと", "1つめ/2つめ", "決まっていないこと"]);
  });
});

describe("findTentativeBlocks", () => {
  it("印の付いたかたまりだけを返す", () => {
    expect(findTentativeBlocks(document)).toHaveLength(2);
  });
});
