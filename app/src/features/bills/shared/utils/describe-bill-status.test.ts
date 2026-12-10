import { describe, expect, it } from "vitest";
import { describeBillStatus } from "./describe-bill-status.ts";

const session = { closedOn: "2026-12-11" };

describe("describeBillStatus", () => {
  it("結果があれば、議決の日と結果を書く", () => {
    expect(
      describeBillStatus(
        { decidedOn: "2026-12-04", result: "passed_as_is" },
        "adopted",
        session
      )
    ).toBe("令和8年12月4日の本会議で「原案可決」となりました。");
  });

  it("継続審査は、審査が続くことを書き添える", () => {
    expect(
      describeBillStatus(
        { decidedOn: "2026-10-14", result: "continued" },
        "continued",
        session
      )
    ).toBe(
      "令和8年10月14日の本会議で「継続審査」となりました。会期が終わったあとも、委員会で審査を続けます。"
    );
  });

  it("審議中は、会期の最終日を書く（採決の予定日とは書かない）", () => {
    expect(
      describeBillStatus({ decidedOn: null, result: null }, "pending", session)
    ).toBe("審議中です。この会期の最終日は令和8年12月11日です。");
    expect(
      describeBillStatus({ decidedOn: null, result: null }, "pending", {
        closedOn: null,
      })
    ).toBe("審議中です。");
  });

  it("採決のない報告と、結果を確認中のもの", () => {
    expect(
      describeBillStatus({ decidedOn: null, result: null }, "reported", session)
    ).toBe("議会への報告で、採決はありません。");
    expect(
      describeBillStatus(
        { decidedOn: null, result: null },
        "unrecorded",
        session
      )
    ).toContain("まだ結果を載せていません");
  });
});
