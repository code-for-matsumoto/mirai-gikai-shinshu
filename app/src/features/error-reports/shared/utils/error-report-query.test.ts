import { describe, expect, it } from "vitest";
import {
  countReportPages,
  errorReportListHref,
  errorReportQuerySchema,
} from "./error-report-query.ts";

describe("errorReportQuerySchema", () => {
  it("既定は未対応の1ページ目。読めない値は既定に戻す", () => {
    expect(errorReportQuerySchema.parse({})).toEqual({
      status: "open",
      page: 1,
    });
    expect(
      errorReportQuerySchema.parse({ status: "nope", page: "-3" })
    ).toEqual({ status: "open", page: 1 });
    expect(errorReportQuerySchema.parse({ status: "all", page: "2" })).toEqual({
      status: "all",
      page: 2,
    });
  });
});

describe("errorReportListHref", () => {
  it("既定の値はクエリに入れない", () => {
    expect(errorReportListHref({})).toBe("/admin/error-reports");
    expect(errorReportListHref({ status: "open", page: 1 })).toBe(
      "/admin/error-reports"
    );
    expect(errorReportListHref({ status: "resolved", page: 3 })).toBe(
      "/admin/error-reports?status=resolved&page=3"
    );
  });
});

describe("countReportPages", () => {
  it("報告がなくても1ページ", () => {
    expect(countReportPages(0)).toBe(1);
    expect(countReportPages(50)).toBe(1);
    expect(countReportPages(51)).toBe(2);
  });
});
