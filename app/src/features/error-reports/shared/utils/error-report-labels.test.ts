import { describe, expect, it } from "vitest";
import {
  excerptReportBody,
  formatErrorReportAuditLabel,
} from "./error-report-labels.ts";

describe("excerptReportBody", () => {
  it("改行を空白にし、長ければ80文字で切る", () => {
    expect(excerptReportBody("金額が\n違います。")).toBe("金額が 違います。");
    expect(excerptReportBody("あ".repeat(81))).toBe(`${"あ".repeat(80)}…`);
    expect(excerptReportBody("あ".repeat(80))).toBe("あ".repeat(80));
  });
});

describe("formatErrorReportAuditLabel", () => {
  it("番号とページだけで作る", () => {
    expect(
      formatErrorReportAuditLabel({
        id: 12,
        pagePath: "/sessions/2026-11-regular/bills/governor-1",
      })
    ).toBe("報告 #12（/sessions/2026-11-regular/bills/governor-1）");
  });
});
