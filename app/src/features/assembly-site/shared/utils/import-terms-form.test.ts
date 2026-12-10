import { describe, expect, it } from "vitest";
import {
  importTermsFormSchema,
  importYearOptions,
} from "./import-terms-form.ts";

function issuesOf(input: unknown) {
  const result = importTermsFormSchema.safeParse(input);
  if (result.success) {
    throw new Error("通ってしまった");
  }
  return result.error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

describe("importTermsFormSchema", () => {
  it("月を選んだ行だけを、会期の一覧にする（フォームの文字列を数にする）", () => {
    expect(
      importTermsFormSchema.parse({
        terms: [
          { kind: "regular", year: "2026", month: "11" },
          { kind: "regular", year: "2026", month: "" },
          { kind: "regular", year: "2026", month: "9" },
          { kind: "extraordinary", year: "", month: "" },
        ],
      })
    ).toEqual({
      terms: [
        { kind: "regular", year: 2026, month: 11 },
        { kind: "regular", year: 2026, month: 9 },
      ],
    });
  });

  it("数のままでも受け付ける（画面の JavaScript から送ったとき）", () => {
    expect(
      importTermsFormSchema.parse({
        terms: [{ kind: "extraordinary", year: 2026, month: 1 }],
      })
    ).toEqual({ terms: [{ kind: "extraordinary", year: 2026, month: 1 }] });
  });

  it("1つも指定がなければ、会期の欄のエラーにする", () => {
    expect(
      issuesOf({ terms: [{ kind: "regular", year: "2026", month: "" }] })
    ).toEqual([
      {
        path: "terms",
        message: "読む会期を1つ以上指定してください（月を選びます）",
      },
    ]);
  });

  it("月があって年がない行は、その行の年のエラーにする", () => {
    expect(
      issuesOf({ terms: [{ kind: "regular", year: "", month: "6" }] })
    ).toEqual([{ path: "terms.0.year", message: "年を選んでください" }]);
  });

  it("同じ会期を2回指定したら、あとの行のエラーにする", () => {
    expect(
      issuesOf({
        terms: [
          { kind: "regular", year: "2026", month: "6" },
          { kind: "regular", year: "2026", month: "6" },
        ],
      })
    ).toEqual([
      { path: "terms.1.month", message: "同じ会期を2回指定しています" },
    ]);
  });

  it("範囲の外の値と、5つ以上の行を弾く", () => {
    expect(
      issuesOf({ terms: [{ kind: "regular", year: "2026", month: "13" }] })
    ).toContainEqual({
      path: "terms.0.month",
      message: "月は1〜12にしてください",
    });
    expect(
      issuesOf({ terms: [{ kind: "special", year: "2026", month: "1" }] })
    ).toContainEqual({
      path: "terms.0.kind",
      message: "定例会か臨時会を選んでください",
    });
    const row = { kind: "regular", year: "2026", month: "" };
    expect(
      issuesOf({ terms: [row, row, row, row, row] }).map((i) => i.path)
    ).toContain("terms");
  });
});

describe("importYearOptions", () => {
  it("今年から令和元年（2019年）までを、新しい順に返す", () => {
    expect(importYearOptions(2021)).toEqual([2021, 2020, 2019]);
  });
});
