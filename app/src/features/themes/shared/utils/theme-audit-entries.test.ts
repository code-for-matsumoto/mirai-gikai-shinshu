import { describe, expect, it } from "vitest";
import { themeAuditEntry } from "./theme-audit-entries.ts";

describe("themeAuditEntry", () => {
  it("だれが・何を・どのテーマに、を名前と slug で残す", () => {
    expect(
      themeAuditEntry(
        { id: "admin-1", name: "管理者" },
        { id: 3, slug: "education", name: "教育" },
        "theme_updated"
      )
    ).toEqual({
      actor: { id: "admin-1", name: "管理者" },
      action: "theme_updated",
      target: { type: "theme", id: 3, label: "教育（education）" },
    });
  });
});
