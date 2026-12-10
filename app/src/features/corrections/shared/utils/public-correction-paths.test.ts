import { describe, expect, it } from "vitest";
import { getPublicPathsForCorrection } from "./public-correction-paths.ts";

describe("getPublicPathsForCorrection", () => {
  it("訂正の履歴のページ・更新情報のフィード・トップを返す", () => {
    expect(getPublicPathsForCorrection()).toEqual([
      "/corrections",
      "/feed.xml",
      "/",
    ]);
  });
});
