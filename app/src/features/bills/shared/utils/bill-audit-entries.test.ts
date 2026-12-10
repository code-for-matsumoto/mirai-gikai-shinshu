import { describe, expect, it } from "vitest";
import {
  billAuditEntry,
  billPublishAuditEntries,
  formatBillAuditLabel,
} from "./bill-audit-entries.ts";

const bill = {
  id: 12,
  numberSeries: "member" as const,
  number: 3,
  title: "通しのテスト用の意見書案",
};

describe("formatBillAuditLabel", () => {
  it("番号と件名で、議案を見分けられるようにする", () => {
    expect(formatBillAuditLabel(bill)).toBe("議第3号 通しのテスト用の意見書案");
  });
});

describe("billPublishAuditEntries", () => {
  it("議案ごとに1件の記録にする", () => {
    const actor = { id: "admin-1", name: "管理者" };
    expect(billPublishAuditEntries(actor, [bill], "bill_unpublished")).toEqual([
      {
        actor,
        action: "bill_unpublished",
        target: {
          type: "bill",
          id: 12,
          label: "議第3号 通しのテスト用の意見書案",
        },
      },
    ]);
  });
});

describe("billAuditEntry", () => {
  const actor = { id: "admin-1", name: "管理者" };

  it("議案のどの部分かを、件名のあとに括弧で足す", () => {
    expect(
      billAuditEntry(actor, bill, "explanation_published", "解説（ふつう）")
    ).toEqual({
      actor,
      action: "explanation_published",
      target: {
        type: "bill",
        id: 12,
        label: "議第3号 通しのテスト用の意見書案（解説（ふつう））",
      },
    });
  });

  it("部分を指定しなければ、議案の番号と件名だけにする", () => {
    expect(billAuditEntry(actor, bill, "preview_deleted").target.label).toBe(
      "議第3号 通しのテスト用の意見書案"
    );
  });
});
