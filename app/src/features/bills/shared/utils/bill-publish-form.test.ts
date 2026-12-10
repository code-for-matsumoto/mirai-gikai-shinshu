import { describe, expect, it } from "vitest";
import { billPublishFormSchema } from "./bill-publish-form.ts";

describe("billPublishFormSchema", () => {
  it("チェックした議案を公開する", () => {
    expect(
      billPublishFormSchema.parse({ op: "selected", ids: ["4", "2", "4"] })
    ).toEqual({ scope: "ids", ids: [4, 2] });
  });

  it("会期の下書きを全部公開する", () => {
    expect(
      billPublishFormSchema.parse({
        op: "session_drafts",
        sessionId: "7",
        ids: ["4"],
      })
    ).toEqual({ scope: "session", sessionId: 7 });
  });

  it("選ばずに押したら、選ぶ欄のエラーにする", () => {
    expect(
      billPublishFormSchema
        .safeParse({ op: "selected", sessionId: "" })
        .error?.issues.map((issue) => [issue.path.join("."), issue.message])
    ).toEqual([["ids", "公開する議案を選んでください"]]);
    expect(
      billPublishFormSchema
        .safeParse({ op: "session_drafts", sessionId: "" })
        .error?.issues.map((issue) => issue.path.join("."))
    ).toEqual(["sessionId"]);
  });

  it("知らない操作を弾く", () => {
    expect(billPublishFormSchema.safeParse({ op: "delete" }).success).toBe(
      false
    );
  });
});
