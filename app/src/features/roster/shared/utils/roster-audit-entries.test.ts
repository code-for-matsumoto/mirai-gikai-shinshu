import { describe, expect, it } from "vitest";
import {
  formatRosterAuditLabel,
  rosterAuditEntry,
} from "./roster-audit-entries.ts";

const snapshot = { id: 3, factionAsOf: "2026-08-12" };

describe("formatRosterAuditLabel", () => {
  it("版の番号と、会派の名簿の時点で、版を見分けられるようにする", () => {
    expect(formatRosterAuditLabel(snapshot)).toBe(
      "名簿の版 3（令和8年8月12日現在）"
    );
  });
});

describe("rosterAuditEntry", () => {
  it("名簿の版を対象にした記録にする", () => {
    const actor = { id: "admin-1", name: "管理者" };
    expect(rosterAuditEntry(actor, snapshot, "roster_discarded")).toEqual({
      actor,
      action: "roster_discarded",
      target: {
        type: "roster",
        id: 3,
        label: "名簿の版 3（令和8年8月12日現在）",
      },
    });
  });
});
