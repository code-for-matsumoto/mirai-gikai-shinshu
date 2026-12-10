import { describe, expect, it } from "vitest";
import {
  describeFetchSummary,
  describeImportRunResult,
  describeImportTerms,
} from "./import-labels.ts";

describe("describeImportTerms", () => {
  it("指定した会期を名前で並べる", () => {
    expect(
      describeImportTerms([
        { kind: "regular", year: 2026, month: 11 },
        { kind: "regular", year: 2026, month: 9 },
      ])
    ).toBe("令和8年11月定例会・令和8年9月定例会");
  });

  it("指定がなければ、開会中の会期と書く", () => {
    expect(describeImportTerms(null)).toBe("開会中と閉会直後の会期");
    expect(describeImportTerms([])).toBe("開会中と閉会直後の会期");
  });
});

describe("describeImportRunResult", () => {
  it("取得したページの数などを並べる", () => {
    expect(
      describeImportRunResult({ pages: 16, sessions: 3, skipped: 0 })
    ).toBe("16ページを取得・会期3件");
    expect(
      describeImportRunResult({ pages: 24, sessions: 4, skipped: 2 })
    ).toBe("24ページを取得・会期4件・上限を超えて読まなかったページ2件");
  });

  it("結果がなければ null", () => {
    expect(describeImportRunResult(null)).toBeNull();
    expect(describeImportRunResult({})).toBeNull();
  });
});

describe("describeFetchSummary", () => {
  it("議案の一覧の件数を並べる（0件は出さない）", () => {
    expect(
      describeFetchSummary("bill_list", {
        bills: 52,
        created: 52,
        updated: 0,
        candidatesCreated: 0,
        candidatesUpdated: 0,
        candidatesDeleted: 0,
        unchanged: 0,
        missing: [],
        skippedSessions: [],
      })
    ).toBe("議案52件・新規52件");
    expect(
      describeFetchSummary("bill_list", {
        bills: 3,
        candidatesCreated: 2,
        missing: ["第3号"],
        skippedSessions: ["令和8年6月定例会"],
      })
    ).toBe(
      "議案3件・候補の追加2件・ページから消えた議案: 第3号・取り込んでいない会期の議案: 令和8年6月定例会"
    );
  });

  it("一覧・会期・日程のページの結果を文にする", () => {
    expect(
      describeFetchSummary("session_list", {
        listed: 40,
        targets: ["令和8年11月定例会"],
      })
    ).toBe("一覧の会期40件・読む会期: 令和8年11月定例会");
    expect(
      describeFetchSummary("session", {
        session: "令和8年11月定例会",
        created: true,
        billListPages: 3,
      })
    ).toBe("令和8年11月定例会（新しく作成）・議案の一覧3ページ");
    expect(describeFetchSummary("schedule", { updated: [] })).toBe(
      "日程は変わらず"
    );
  });

  it("summary がなければ null", () => {
    expect(describeFetchSummary("bill_list", null)).toBeNull();
  });
});
