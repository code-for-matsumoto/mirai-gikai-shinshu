import { describe, expect, it } from "vitest";
import { toFetchRecordView, toImportRunView } from "./import-views.ts";

const NOW = new Date("2026-12-10T06:00:00Z");

const RUNNING = {
  id: 2,
  status: "running" as const,
  trigger: "cron" as const,
  target: "bills" as const,
  terms: null,
  finishedAt: null,
  result: null,
  errorMessage: null,
};

describe("toImportRunView", () => {
  it("始まって30分たっていない実行中の記録は、実行中と出す", () => {
    expect(
      toImportRunView({ ...RUNNING, startedAt: "2026-12-10T05:45:00Z" }, NOW)
    ).toMatchObject({ statusLabel: "実行中", stalled: false });
  });

  it("実行中のまま30分より長くたった記録は、止まっている可能性があると出す", () => {
    expect(
      toImportRunView({ ...RUNNING, startedAt: "2026-12-10T05:00:00Z" }, NOW)
    ).toMatchObject({
      status: "running",
      statusLabel: "止まっている可能性",
      stalled: true,
    });
  });

  it("状態・起動のしかた・会期・結果を表示用にする", () => {
    expect(
      toImportRunView(
        {
          id: 1,
          status: "succeeded",
          trigger: "admin",
          target: "bills",
          terms: [{ kind: "regular", year: 2026, month: 6 }],
          startedAt: "2026-12-10T05:00:00Z",
          finishedAt: "2026-12-10T05:01:00Z",
          result: { pages: 6, sessions: 1, skipped: 0 },
          errorMessage: null,
        },
        NOW
      )
    ).toEqual({
      id: 1,
      status: "succeeded",
      statusLabel: "完了",
      stalled: false,
      triggerLabel: "手で起動",
      termsText: "令和8年6月定例会",
      startedAt: "2026-12-10T05:00:00Z",
      finishedAt: "2026-12-10T05:01:00Z",
      resultText: "6ページを取得・会期1件",
      errorMessage: null,
    });
  });
});

describe("toFetchRecordView", () => {
  it("読めなかった理由を、種類と内容でつなぐ", () => {
    const view = toFetchRecordView({
      id: 2,
      url: "https://www.pref.nagano.lg.jp/gikai/x.html",
      pageKind: "bill_list",
      fetchedAt: "2026-12-10T05:00:00Z",
      httpStatus: 200,
      changed: true,
      outcome: "unreadable",
      errorKind: "table_not_found",
      errorMessage: "議案の表が見つからない: 本文",
      summary: null,
    });
    expect(view).toMatchObject({
      pageKindLabel: "議案の一覧",
      outcomeLabel: "読めなかった",
      error: "table_not_found: 議案の表が見つからない: 本文",
      summaryText: null,
    });
  });

  it("成功した記録には理由を付けない", () => {
    expect(
      toFetchRecordView({
        id: 3,
        url: "https://www.pref.nagano.lg.jp/gikai/x.html",
        pageKind: "schedule",
        fetchedAt: "2026-12-10T05:00:00Z",
        httpStatus: 200,
        changed: false,
        outcome: "succeeded",
        errorKind: null,
        errorMessage: null,
        summary: { updated: [] },
      }).error
    ).toBeNull();
  });
});
