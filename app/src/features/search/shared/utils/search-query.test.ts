import { describe, expect, it } from "vitest";
import {
  isSearchPath,
  parseSearchQuery,
  SEARCH_QUERY_MAX_LENGTH,
  spellingVariants,
} from "./search-query.ts";

describe("parseSearchQuery", () => {
  it("前後の空白を除いて、語に分ける", () => {
    expect(parseSearchQuery("  予算  ")).toEqual({
      text: "予算",
      terms: [["予算"]],
    });
  });

  it("全角の空白でも区切り、同じ語は1つにする", () => {
    expect(parseSearchQuery("子ども　医療 子ども")?.terms).toEqual([
      ["子ども"],
      ["医療"],
    ]);
  });

  it("空・空白だけ・値がないときは null", () => {
    expect(parseSearchQuery("")).toBeNull();
    expect(parseSearchQuery(" 　 ")).toBeNull();
    expect(parseSearchQuery(undefined)).toBeNull();
  });

  it("q が複数あれば、最後のものを使う", () => {
    expect(parseSearchQuery(["教育", "医療"])?.text).toBe("医療");
  });

  it("長すぎる検索語は切り詰める", () => {
    const parsed = parseSearchQuery("あ".repeat(80));
    expect(parsed?.text).toHaveLength(SEARCH_QUERY_MAX_LENGTH);
  });

  it("語は5つまで使う", () => {
    expect(parseSearchQuery("a b c d e f g")?.terms).toHaveLength(5);
  });

  it("制御文字は区切りとして扱う", () => {
    expect(parseSearchQuery("予算\u0000条例")?.terms).toEqual([
      ["予算"],
      ["条例"],
    ]);
  });

  it("% と _ は、ふつうの文字として残す（DB では文字として探す）", () => {
    expect(parseSearchQuery("100%")?.terms[0]).toContain("100%");
    expect(parseSearchQuery("a_b")?.terms[0]).toContain("a_b");
  });
});

describe("spellingVariants", () => {
  it("半角の数字は、全角の候補も足す", () => {
    expect(spellingVariants("8年度")).toEqual(["8年度", "８年度"]);
  });

  it("全角の数字は、半角の候補も足す", () => {
    expect(spellingVariants("第３号")).toEqual(["第３号", "第3号"]);
  });

  it("揺れのない語は、そのまま1つ", () => {
    expect(spellingVariants("予算")).toEqual(["予算"]);
  });
});

describe("isSearchPath", () => {
  it("検索のページだけを見分ける", () => {
    expect(isSearchPath("/search")).toBe(true);
    expect(isSearchPath("/search/")).toBe(true);
    expect(isSearchPath("/searching")).toBe(false);
    expect(isSearchPath("/themes")).toBe(false);
  });
});
