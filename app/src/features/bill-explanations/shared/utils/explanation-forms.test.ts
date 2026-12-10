import { describe, expect, it } from "vitest";
import { PUBLISH_CHECKLIST } from "../data/publish-checklist.ts";
import {
  explanationEditFormSchema,
  explanationPublishFormSchema,
} from "./explanation-forms.ts";

const blankSource = {
  title: "",
  publisher: "",
  url: "",
  pageUrl: "",
  checkedOn: "",
};

const valid = {
  headline: " 見出し ",
  summary: "要約。",
  body: "1行目\r\n2行目",
  origin: "ai_draft",
  sources: [
    {
      title: "議案説明要旨",
      publisher: "長野県",
      url: "https://example.com/a.pdf",
      pageUrl: "",
      checkedOn: "2026-12-01",
    },
    blankSource,
  ],
};

describe("explanationEditFormSchema", () => {
  it("前後の空白を除き、改行をそろえ、空の出典の行を除く", () => {
    const parsed = explanationEditFormSchema.parse(valid);
    expect(parsed).toEqual({
      headline: "見出し",
      summary: "要約。",
      body: "1行目\n2行目",
      origin: "ai_draft",
      sources: [
        {
          title: "議案説明要旨",
          publisher: "長野県",
          url: "https://example.com/a.pdf",
          pageUrl: null,
          checkedOn: "2026-12-01",
        },
      ],
    });
  });

  it("見出し・要約・本文が空なら、欄ごとに誤りを返す", () => {
    const result = explanationEditFormSchema.safeParse({
      ...valid,
      headline: "",
      summary: " ",
      body: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(
      expect.arrayContaining(["headline", "summary", "body"])
    );
  });

  it("書きかけの出典の行は、足りない欄を誤りにする。URL は https だけ", () => {
    const result = explanationEditFormSchema.safeParse({
      ...valid,
      sources: [{ ...blankSource, title: "資料", url: "javascript:alert(1)" }],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual(
      expect.arrayContaining([
        "sources.0.url",
        "sources.0.publisher",
        "sources.0.checkedOn",
      ])
    );
  });

  it("出典がなくても保存できる", () => {
    expect(
      explanationEditFormSchema.parse({ ...valid, sources: undefined }).sources
    ).toEqual([]);
  });
});

describe("explanationPublishFormSchema", () => {
  const all = PUBLISH_CHECKLIST.map((item) => String(item.number));

  it("すべての項目にチェックしていれば通す", () => {
    expect(
      explanationPublishFormSchema.safeParse({
        checkedRevision: "3",
        checklist: all,
      }).success
    ).toBe(true);
  });

  it("1つでもチェックが欠けていたら通さない", () => {
    for (const missing of all) {
      expect(
        explanationPublishFormSchema.safeParse({
          checkedRevision: "3",
          checklist: all.filter((number) => number !== missing),
        }).success
      ).toBe(false);
    }
    expect(
      explanationPublishFormSchema.safeParse({ checkedRevision: "3" }).success
    ).toBe(false);
  });

  it("確かめた版がなければ通さない", () => {
    expect(
      explanationPublishFormSchema.safeParse({ checklist: all }).success
    ).toBe(false);
  });
});
