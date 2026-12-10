import { describe, expect, it } from "vitest";
import {
  billShareImageCard,
  sessionShareImageCard,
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
