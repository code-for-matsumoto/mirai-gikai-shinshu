import { describe, expect, it } from "vitest";
import {
  billShareImageCard,
  sessionShareImageCard,
  themeShareImageCard,
} from "./share-image-cards.ts";

describe("billShareImageCard", () => {
  it("会期名と番号を上の行に、件名を大きく出す", () => {
    expect(
      billShareImageCard(
        { name: "令和8年11月定例会" },
        {
          numberLabel: "第1号",
          title: "令和８年度長野県一般会計補正予算（第３号）案",
        }
      )
    ).toEqual({
      eyebrow: "令和8年11月定例会 第1号",
      title: "令和８年度長野県一般会計補正予算（第３号）案",
    });
  });
});

describe("sessionShareImageCard", () => {
  it("回次が分かれば、上の行に入れる", () => {
    expect(
      sessionShareImageCard({
        name: "令和8年11月定例会",
        numberLabel: "第445回",
      })
    ).toEqual({
      eyebrow: "長野県議会 第445回",
      title: "令和8年11月定例会の議案",
    });
  });

  it("回次が分からなければ、県議会の名前だけにする", () => {
    expect(
      sessionShareImageCard({ name: "令和8年5月臨時会", numberLabel: null })
        .eyebrow
    ).toBe("長野県議会");
  });
});

describe("themeShareImageCard", () => {
  it("テーマの名前を件名にする（件数は入れない）", () => {
    expect(themeShareImageCard({ name: "医療・福祉" })).toEqual({
      eyebrow: "長野県議会 テーマから探す",
      title: "医療・福祉に関わる議案",
    });
  });
});
