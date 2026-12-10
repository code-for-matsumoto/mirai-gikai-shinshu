import { describe, expect, it } from "vitest";
import {
  getPublicPathsForBillThemes,
  getPublicPathsForTheme,
  themeHref,
} from "./public-theme-paths.ts";

describe("themeHref", () => {
  it("テーマのページの URL を slug から作る", () => {
    expect(themeHref("health-welfare")).toBe("/themes/health-welfare");
  });
});

describe("getPublicPathsForTheme", () => {
  it("トップ・テーマの一覧・テーマのページと、その共有用の画像を返す", () => {
    expect(getPublicPathsForTheme("childcare")).toEqual([
      "/",
      "/themes",
      "/themes/childcare",
      "/og/themes/childcare",
    ]);
  });
});

describe("getPublicPathsForBillThemes", () => {
  it("テーマの一覧と、重ならないテーマのページを返す", () => {
    expect(
      getPublicPathsForBillThemes(["childcare", "education", "childcare"])
    ).toEqual(["/themes", "/themes/childcare", "/themes/education"]);
  });

  it("テーマがなければ空", () => {
    expect(getPublicPathsForBillThemes([])).toEqual([]);
  });
});
