import { describe, expect, it } from "vitest";
import { questionNoticeAuditEntry } from "./question-notice-audit-entries.ts";

describe("questionNoticeAuditEntry", () => {
  it("会期の名前と版の番号を、対象の文にする", () => {
    expect(
      questionNoticeAuditEntry(
        { id: "admin-1", name: "管理者" },
        { snapshotId: 3, sessionName: "令和8年11月定例会" },
        "question_notices_published"
      )
    ).toEqual({
      actor: { id: "admin-1", name: "管理者" },
      action: "question_notices_published",
      target: {
        type: "question_notices",
        id: 3,
        label: "令和8年11月定例会の発言通告（版 3）",
      },
    });
  });
});
