import { describe, expect, it } from "vitest";
import {
  AUDIT_LOGS_PER_PAGE,
  auditLogHref,
  auditLogQuerySchema,
  countPages,
} from "./audit-log-query.ts";

describe("auditLogQuerySchema", () => {
  it("絞り込みとページを読む", () => {
    expect(auditLogQuerySchema.parse({ target: "bill", page: "3" })).toEqual({
      target: "bill",
      page: 3,
    });
  });

  it("読めない値は既定に戻す", () => {
    expect(auditLogQuerySchema.parse({})).toEqual({ page: 1 });
    expect(
      auditLogQuerySchema.parse({ target: "unknown", page: "-1" })
    ).toEqual({ target: undefined, page: 1 });
    expect(auditLogQuerySchema.parse({ page: "abc" })).toEqual({ page: 1 });
  });
});

describe("countPages", () => {
  it("記録がなくても1ページ", () => {
    expect(countPages(0)).toBe(1);
    expect(countPages(AUDIT_LOGS_PER_PAGE)).toBe(1);
    expect(countPages(AUDIT_LOGS_PER_PAGE + 1)).toBe(2);
  });
});

describe("auditLogHref", () => {
  it("既定の値はクエリに入れない", () => {
    expect(auditLogHref({})).toBe("/admin/audit-logs");
    expect(auditLogHref({ page: 1 })).toBe("/admin/audit-logs");
    expect(auditLogHref({ target: "admin", page: 2 })).toBe(
      "/admin/audit-logs?target=admin&page=2"
    );
  });
});
