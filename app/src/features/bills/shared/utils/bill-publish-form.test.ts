import { describe, expect, it } from "vitest";
import {
  billPublishFormSchema,
  billSinglePublishFormSchema,
} from "./bill-publish-form.ts";

/** 議案の基本情報だけを公開するときに確かめる項目（1・3・5）の印。 */
const CHECKED = ["1", "3", "5"];

describe("billPublishFormSchema", () => {
  it("チェックした議案を公開する", () => {
    expect(
      billPublishFormSchema.parse({
        op: "selected",
        ids: ["4", "2", "4"],
        checklist: CHECKED,
      })
    ).toEqual({ scope: "ids", ids: [4, 2] });
  });

  it("会期の下書きを全部公開する", () => {
    expect(
      billPublishFormSchema.parse({
        op: "session_drafts",
        sessionId: "7",
        ids: ["4"],
        checklist: CHECKED,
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

  it("確かめる項目のどれかにチェックしていなければ、公開しない", () => {
    for (const checklist of [undefined, [], ["1", "3"], "1"]) {
      expect(
        billPublishFormSchema
          .safeParse({ op: "selected", ids: ["4"], checklist })
          .error?.issues.map((issue) => [issue.path.join("."), issue.message])
      ).toEqual([
        ["checklist", "公開の前に確かめる項目の、すべてにチェックしてください"],
      ]);
    }
    expect(
      billPublishFormSchema.safeParse({
        op: "session_drafts",
        sessionId: "7",
        checklist: ["1", "5"],
      }).success
    ).toBe(false);
  });

  it("解説の項目（2 など）が足りなくても、議案の公開には要らない", () => {
    expect(
      billPublishFormSchema.safeParse({
        op: "selected",
        ids: ["4"],
        checklist: ["5", "3", "1"],
      }).success
    ).toBe(true);
  });
});

describe("billSinglePublishFormSchema", () => {
  it("確かめる項目のすべてにチェックしていれば通す", () => {
    expect(billSinglePublishFormSchema.parse({ checklist: CHECKED })).toEqual({
      checklist: CHECKED,
    });
  });

  it("チェックが足りなければ、確かめる項目の誤りにする", () => {
    for (const checklist of [undefined, ["1"], ["1", "3"]]) {
      expect(
        billSinglePublishFormSchema
          .safeParse({ checklist })
          .error?.issues.map((issue) => issue.path.join("."))
      ).toEqual(["checklist"]);
    }
  });
});
