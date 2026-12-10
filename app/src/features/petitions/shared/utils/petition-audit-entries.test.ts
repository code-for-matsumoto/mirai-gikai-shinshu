import { describe, expect, it } from "vitest";
import {
  formatPetitionAuditLabel,
  petitionPublishAuditEntries,
} from "./petition-audit-entries.ts";

const petition = {
  id: 7,
  kind: "chinjo" as const,
  number: 9001,
  title: "見本の陳情（通しのテスト用）",
};

describe("formatPetitionAuditLabel", () => {
  it("受理番号と件名で、請願・陳情を見分けられるようにする", () => {
    expect(formatPetitionAuditLabel(petition)).toBe(
      "陳第9001号 見本の陳情（通しのテスト用）"
    );
  });
});

describe("petitionPublishAuditEntries", () => {
  const actor = { id: "admin-1", name: "管理者" };

  it("請願・陳情ごとに1件の記録にする", () => {
    expect(
      petitionPublishAuditEntries(
        actor,
        [petition, { ...petition, id: 8, kind: "seigan", number: 9002 }],
        "petition_published"
      )
    ).toEqual([
      {
        actor,
        action: "petition_published",
        target: {
          type: "petition",
          id: 7,
          label: "陳第9001号 見本の陳情（通しのテスト用）",
        },
      },
      {
        actor,
        action: "petition_published",
        target: {
          type: "petition",
          id: 8,
          label: "請第9002号 見本の陳情（通しのテスト用）",
        },
      },
    ]);
  });

  it("公開したものがなければ、記録しない", () => {
    expect(
      petitionPublishAuditEntries(actor, [], "petition_unpublished")
    ).toEqual([]);
  });
});
