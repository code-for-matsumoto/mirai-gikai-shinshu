import { describe, expect, it } from "vitest";
import {
  normalizeReportPagePath,
  parseReportablePagePath,
} from "./report-page-path.ts";

describe("normalizeReportPagePath", () => {
  it("サイトの中のパスはそのまま通す", () => {
    expect(
      normalizeReportPagePath("/sessions/2026-11-regular/bills/governor-1")
    ).toBe("/sessions/2026-11-regular/bills/governor-1");
  });

  it("クエリと # から後ろ、末尾の / を落とす", () => {
    expect(
      normalizeReportPagePath(
        "/sessions/2026-11-regular/bills/governor-1/?utm=x#bill-facts"
      )
    ).toBe("/sessions/2026-11-regular/bills/governor-1");
    expect(normalizeReportPagePath("/?a=1")).toBe("/");
  });

  it("ほかのサイトを指すもの・パスでないものは通さない", () => {
    for (const value of [
      "https://example.com/sessions",
      "//example.com/sessions",
      "/\\example.com",
      "javascript:alert(1)",
      "sessions/2026-11-regular",
      "",
      "?a=1",
    ]) {
      expect(normalizeReportPagePath(value), value).toBeNull();
    }
  });

  it("文字列でないもの・使わない文字・.. の区切り・長すぎるものは通さない", () => {
    expect(normalizeReportPagePath(123)).toBeNull();
    expect(normalizeReportPagePath(null)).toBeNull();
    expect(normalizeReportPagePath("/sessions/%2e%2e/admin")).toBeNull();
    expect(normalizeReportPagePath("/sessions/../admin")).toBeNull();
    expect(normalizeReportPagePath("/会期")).toBeNull();
    expect(normalizeReportPagePath(`/${"a".repeat(300)}`)).toBeNull();
  });
});

describe("parseReportablePagePath", () => {
  it("議案のページを読む", () => {
    expect(
      parseReportablePagePath("/sessions/2026-11-regular/bills/governor-1")
    ).toEqual({
      kind: "bill",
      sessionSlug: "2026-11-regular",
      billSlug: "governor-1",
    });
  });

  it("報告を受け付けないページは null", () => {
    for (const path of [
      "/",
      "/sessions/2026-11-regular",
      "/admin/bills/1",
      "/preview/bills/abc",
      "/sessions/2026-11-regular/bills/governor-1/extra",
    ]) {
      expect(parseReportablePagePath(path), path).toBeNull();
    }
  });
});
