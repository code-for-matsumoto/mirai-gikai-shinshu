import { describe, expect, it } from "vitest";
import {
  findUpdatedOn,
  joinPersonName,
  readNumber,
  splitPersonName,
} from "./roster-text.ts";

describe("splitPersonName", () => {
  it("空白で姓と名に分ける（全角の空白も）", () => {
    expect(splitPersonName("埋橋　茂人")).toEqual({
      family: "埋橋",
      given: "茂人",
    });
    expect(splitPersonName(" 青木 崇 ")).toEqual({
      family: "青木",
      given: "崇",
    });
  });

  it("空白がなければ、全体を姓にする", () => {
    expect(splitPersonName("グレート無茶")).toEqual({
      family: "グレート無茶",
      given: null,
    });
  });
});

describe("joinPersonName", () => {
  it("姓と名を半角の空白でつなぐ。名がなければ姓だけ", () => {
    expect(joinPersonName("青木", "崇")).toBe("青木 崇");
    expect(joinPersonName("グレート無茶", null)).toBe("グレート無茶");
  });
});

describe("readNumber", () => {
  it("全角の数字も読む。なければ null", () => {
    expect(readNumber("定数１１")).toBe(11);
    expect(readNumber("24人")).toBe(24);
    expect(readNumber("－")).toBeNull();
  });
});

describe("findUpdatedOn", () => {
  it("「更新日：2026年9月2日」を YYYY-MM-DD にする", () => {
    expect(
      findUpdatedOn([
        { type: "heading", level: 1, text: "名簿" },
        { type: "text", text: "更新日：２０２６年９月２日" },
      ])
    ).toBe("2026-09-02");
  });

  it("なければ null", () => {
    expect(findUpdatedOn([{ type: "text", text: "名簿" }])).toBeNull();
  });
});
