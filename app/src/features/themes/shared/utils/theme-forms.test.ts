import { describe, expect, it } from "vitest";
import {
  billThemesFormSchema,
  isThemeSlug,
  themeCreateFormSchema,
  themeEditFormSchema,
} from "./theme-forms.ts";

describe("isThemeSlug", () => {
  it("英小文字・数字と、間のハイフンを受け付ける", () => {
    expect(isThemeSlug("childcare")).toBe(true);
    expect(isThemeSlug("health-welfare")).toBe(true);
    expect(isThemeSlug("covid19")).toBe(true);
  });

  it("大文字・日本語・空白・端や続きのハイフン・長すぎるものは受け付けない", () => {
    for (const value of [
      "",
      "Childcare",
      "子育て",
      "child care",
      "-childcare",
      "childcare-",
      "health--welfare",
      "a".repeat(41),
    ]) {
      expect(isThemeSlug(value), value).toBe(false);
    }
  });
});

describe("themeCreateFormSchema", () => {
  it("前後の空白を除き、slug は小文字にそろえる", () => {
    expect(
      themeCreateFormSchema.parse({
        slug: " Agriculture ",
        name: " 農業 ",
        description: " 田畑と農家に関わる議案です。 ",
        sortOrder: "90",
      })
    ).toEqual({
      slug: "agriculture",
      name: "農業",
      description: "田畑と農家に関わる議案です。",
      sortOrder: 90,
    });
  });

  it("説明は空でよい", () => {
    expect(
      themeEditFormSchema.parse({ name: "農業", sortOrder: "0" }).description
    ).toBe("");
  });

  it("名前が空・長すぎる、並び順が負のときは、欄ごとの誤りにする", () => {
    const result = themeCreateFormSchema.safeParse({
      slug: "子育て",
      name: " ",
      description: "あ".repeat(121),
      sortOrder: "-1",
    });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(
      expect.arrayContaining(["slug", "name", "description", "sortOrder"])
    );
  });
});

describe("billThemesFormSchema", () => {
  it("チェックしたテーマの id を、重なりなく数の配列にする", () => {
    expect(
      billThemesFormSchema.parse({ themeIds: ["3", "1", "3"] }).themeIds
    ).toEqual([3, 1]);
  });

  it("1つだけでも配列にする", () => {
    expect(billThemesFormSchema.parse({ themeIds: "2" }).themeIds).toEqual([2]);
  });

  it("何も選ばなければ空（すべて外す）", () => {
    expect(billThemesFormSchema.parse({}).themeIds).toEqual([]);
  });

  it("読めない id は誤りにする", () => {
    expect(billThemesFormSchema.safeParse({ themeIds: ["x"] }).success).toBe(
      false
    );
  });
});
