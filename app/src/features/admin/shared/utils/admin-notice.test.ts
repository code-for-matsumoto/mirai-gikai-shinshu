import { describe, expect, it } from "vitest";
import { describeNotice, toNoticeQuery } from "./admin-notice.ts";

describe("toNoticeQuery", () => {
  it("種類と件数をクエリにする。0件の内訳は入れない", () => {
    expect(
      toNoticeQuery({ kind: "applied", count: 3, stale: 0, invalid: 1 })
    ).toEqual({ notice: "applied", count: "3", invalid: "1" });
  });
});

describe("describeNotice", () => {
  it("クエリから知らせの文を作る", () => {
    expect(describeNotice({ notice: "published", count: "5" })).toEqual({
      tone: "success",
      lines: ["5件の議案を公開しました。"],
    });
  });

  it("反映できなかった候補があれば、注意として理由を足す", () => {
    const message = describeNotice(
      toNoticeQuery({ kind: "applied", count: 30, stale: 2 })
    );
    expect(message?.tone).toBe("caution");
    expect(message?.lines).toHaveLength(2);
    expect(message?.lines[1]).toContain("2件は");
  });

  it("知らせがない・知らない種類・読めない件数なら null", () => {
    expect(describeNotice({})).toBeNull();
    expect(describeNotice({ notice: "unknown" })).toBeNull();
    expect(describeNotice({ notice: "published", count: "-1" })).toBeNull();
  });

  it("同じ名前が並んだクエリは、最後の値を使う", () => {
    expect(
      describeNotice({ notice: ["published", "bill_saved"] })?.lines
    ).toEqual(["議案を保存しました。"]);
  });
});
