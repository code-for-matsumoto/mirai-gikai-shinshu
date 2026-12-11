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

  it("請願・陳情の知らせは、議案と言わない", () => {
    expect(
      describeNotice({ notice: "petitions_published", count: "4" })?.lines
    ).toEqual(["4件の請願・陳情を公開しました。"]);
    const applied = describeNotice(
      toNoticeQuery({ kind: "petition_applied", count: 1, invalid: 1 })
    );
    expect(applied?.tone).toBe("caution");
    expect(applied?.lines.join("")).not.toContain("議案");
  });

  it("まとめて作らせ始めた知らせに、件数を入れる", () => {
    const message = describeNotice(
      toNoticeQuery({ kind: "ai_draft_batch_started", count: 12 })
    );
    expect(message?.tone).toBe("success");
    expect(message?.lines[0]).toContain("12件の議案の下書きを");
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
