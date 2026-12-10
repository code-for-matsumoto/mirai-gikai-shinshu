import { describe, expect, it } from "vitest";
import { describePetitionResult } from "./describe-petition-result.ts";

describe("describePetitionResult", () => {
  it("結果がなければ、審査中と言う", () => {
    expect(describePetitionResult({ result: null, decidedOn: null })).toBe(
      "まだ審査の結果は出ていません。委員会で審査され、本会議で結果が決まります。"
    );
  });

  it("決まった日があれば、文の頭に付ける", () => {
    expect(
      describePetitionResult({ result: "adopted", decidedOn: "2026-07-03" })
    ).toBe("令和8年7月3日に、議会が採択しました。");
    expect(
      describePetitionResult({ result: "withdrawn", decidedOn: "2026-06-26" })
    ).toBe("令和8年6月26日に、出した人からの取下げが認められました。");
  });

  it("決まった日がなければ、日付を付けない", () => {
    expect(
      describePetitionResult({ result: "unfinished", decidedOn: null })
    ).toBe("審査が終わらないまま、結論が出ずに終わりました（審議未了）。");
  });
});
