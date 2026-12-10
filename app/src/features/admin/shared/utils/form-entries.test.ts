import { describe, expect, it } from "vitest";
import { formEntriesToObject } from "./form-entries.ts";

describe("formEntriesToObject", () => {
  it("名前の形ごとに、文字列・配列・オブジェクトの配列にする", () => {
    expect(
      formEntriesToObject([
        ["title", "件名"],
        ["billIds[]", "1"],
        ["billIds[]", "2"],
        ["steps[0][step]", "introduced"],
        ["steps[0][occurredOn]", ""],
        ["steps[1][step]", "decided"],
      ])
    ).toEqual({
      title: "件名",
      billIds: ["1", "2"],
      steps: [{ step: "introduced", occurredOn: "" }, { step: "decided" }],
    });
  });

  it("同じ名前が続けば最後の値にする（Void がフォームを読むときと同じ）", () => {
    expect(
      formEntriesToObject([
        ["rep", "1"],
        ["rep", "2"],
      ])
    ).toEqual({ rep: "2" });
  });

  it("1つだけの [] も配列にする", () => {
    expect(formEntriesToObject([["billIds[]", "5"]])).toEqual({
      billIds: ["5"],
    });
  });

  it("配列の抜けた位置を詰め、ファイルは無視する", () => {
    expect(
      formEntriesToObject([
        ["rows[0][a]", "x"],
        ["rows[2][a]", "y"],
        ["file", new File(["x"], "x.txt")],
      ])
    ).toEqual({ rows: [{ a: "x" }, { a: "y" }] });
  });
});
