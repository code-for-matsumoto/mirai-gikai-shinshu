import { describe, expect, it } from "vitest";
import {
  assessImportHealth,
  countLeadingFailures,
  fetchProblemsSince,
  type ImportHealthInput,
} from "./assess-import-health.ts";

// 日本時間 2026-12-10 18:00。17時の定期実行が終わったあと。
const NOW = new Date("2026-12-10T09:00:00Z");
const PAGE_A = "https://www.pref.nagano.lg.jp/gikai/a.html";
const PAGE_B = "https://www.pref.nagano.lg.jp/gikai/b.html";
const PAGE_C = "https://www.pref.nagano.lg.jp/gikai/c.html";

/** 問題のない状態（17時の定期実行が完了し、取得もすべて成功）。 */
function healthy(): ImportHealthInput {
  return {
    latestRun: { status: "succeeded", startedAt: "2026-12-10T08:00:00Z" },
    latestSucceededRun: {
      startedAt: "2026-12-10T08:00:00Z",
      finishedAt: "2026-12-10T08:02:00Z",
    },
    unfinishedRuns: [],
    recentFetchRecords: [
      {
        url: PAGE_A,
        outcome: "succeeded",
        fetchedAt: "2026-12-10T08:01:00Z",
      },
      {
        url: PAGE_A,
        outcome: "succeeded",
        fetchedAt: "2026-12-09T22:01:00Z",
      },
    ],
    now: NOW,
  };
}

function kinds(input: ImportHealthInput): string[] {
  return assessImportHealth(input).issues.map((issue) => issue.kind);
}

describe("assessImportHealth", () => {
  it("完了した取り込みが新しく、取得も成功していれば、問題なし", () => {
    expect(assessImportHealth(healthy())).toEqual({
      issues: [],
      lastSucceededAt: "2026-12-10T08:02:00Z",
      checkedFetches: 2,
      lookbackDays: 7,
    });
  });

  it("まだ1回も取り込んでいなければ、そう知らせる（完了していない、とは出さない）", () => {
    expect(
      kinds({
        ...healthy(),
        latestRun: null,
        latestSucceededRun: null,
        recentFetchRecords: [],
      })
    ).toEqual(["never_imported"]);
  });

  it("最後の取り込みが失敗したら、知らせる", () => {
    const health = assessImportHealth({
      ...healthy(),
      latestRun: { status: "failed", startedAt: "2026-12-10T08:00:00Z" },
      latestSucceededRun: {
        startedAt: "2026-12-09T22:00:00Z",
        finishedAt: "2026-12-09T22:02:00Z",
      },
    });
    expect(health.issues).toMatchObject([
      { kind: "latest_run_failed", level: "danger", href: "/admin/imports" },
    ]);
    expect(health.issues[0].detail).toContain("12月10日 17:00");
  });

  it("26時間ちょうどまでは、完了していないとは言わない", () => {
    expect(
      kinds({
        ...healthy(),
        latestSucceededRun: {
          startedAt: "2026-12-09T06:58:00Z",
          finishedAt: "2026-12-09T07:00:00Z",
        },
      })
    ).toEqual([]);
  });

  it("26時間より長く完了していなければ、最後に完了した時刻を添えて知らせる", () => {
    const health = assessImportHealth({
      ...healthy(),
      latestSucceededRun: {
        startedAt: "2026-12-09T06:58:00Z",
        finishedAt: "2026-12-09T06:59:59Z",
      },
    });
    expect(health.issues.map((issue) => issue.kind)).toEqual([
      "no_recent_success",
    ]);
    expect(health.issues[0].detail).toContain("12月9日 15:59");
  });

  it("実行の記録はあるが、完了したものが1つもなければ知らせる", () => {
    expect(
      kinds({
        ...healthy(),
        latestRun: { status: "failed", startedAt: "2026-12-10T08:00:00Z" },
        latestSucceededRun: null,
      })
    ).toEqual(["latest_run_failed", "no_recent_success"]);
  });

  it("30分より長く実行中のままの記録があれば、止まっているかもしれないと知らせる", () => {
    const health = assessImportHealth({
      ...healthy(),
      unfinishedRuns: [
        { startedAt: "2026-12-10T08:50:00Z" },
        { startedAt: "2026-12-10T08:00:00Z" },
      ],
    });
    expect(health.issues).toMatchObject([
      { kind: "stalled_run", level: "warning" },
    ]);
    expect(health.issues[0].detail).toContain("1件");
  });

  it("同じページが2回続けて失敗したら「続けて読めない」、1回なら様子見として知らせる", () => {
    const health = assessImportHealth({
      ...healthy(),
      recentFetchRecords: [
        {
          url: PAGE_A,
          outcome: "unreadable",
          fetchedAt: "2026-12-10T08:01:00Z",
        },
        {
          url: PAGE_B,
          outcome: "fetch_failed",
          fetchedAt: "2026-12-10T08:01:00Z",
        },
        {
          url: PAGE_C,
          outcome: "succeeded",
          fetchedAt: "2026-12-10T08:01:00Z",
        },
        {
          url: PAGE_A,
          outcome: "unreadable",
          fetchedAt: "2026-12-09T22:01:00Z",
        },
        {
          url: PAGE_B,
          outcome: "succeeded",
          fetchedAt: "2026-12-09T22:01:00Z",
        },
        {
          url: PAGE_C,
          outcome: "import_failed",
          fetchedAt: "2026-12-09T22:01:00Z",
        },
      ],
    });
    expect(health.issues).toMatchObject([
      {
        kind: "repeated_fetch_failures",
        level: "danger",
        href: "/admin/imports?problems=1",
      },
      { kind: "latest_fetch_failed", level: "warning" },
    ]);
    expect(health.issues[0].detail).toContain("読めなかった 1ページ");
    expect(health.issues[1].detail).toContain("通信の失敗 1ページ");
  });

  it("danger の知らせを、warning より先に並べる", () => {
    expect(
      kinds({
        ...healthy(),
        latestRun: { status: "failed", startedAt: "2026-12-10T08:00:00Z" },
        unfinishedRuns: [{ startedAt: "2026-12-10T07:00:00Z" }],
        recentFetchRecords: [
          {
            url: PAGE_A,
            outcome: "fetch_failed",
            fetchedAt: "2026-12-10T08:01:00Z",
          },
          {
            url: PAGE_B,
            outcome: "unreadable",
            fetchedAt: "2026-12-10T08:01:00Z",
          },
          {
            url: PAGE_B,
            outcome: "unreadable",
            fetchedAt: "2026-12-09T22:01:00Z",
          },
        ],
      })
    ).toEqual([
      "latest_run_failed",
      "repeated_fetch_failures",
      "stalled_run",
      "latest_fetch_failed",
    ]);
  });
});

describe("countLeadingFailures", () => {
  it("新しい方から、成功が出るまでの失敗を数える", () => {
    expect(
      countLeadingFailures([
        { url: PAGE_A, outcome: "unreadable", fetchedAt: "3" },
        { url: PAGE_A, outcome: "succeeded", fetchedAt: "2" },
        { url: PAGE_A, outcome: "unreadable", fetchedAt: "1" },
        { url: PAGE_B, outcome: "succeeded", fetchedAt: "3" },
        { url: PAGE_B, outcome: "fetch_failed", fetchedAt: "2" },
      ])
    ).toEqual([{ url: PAGE_A, failures: 1, latestOutcome: "unreadable" }]);
  });
});

describe("fetchProblemsSince", () => {
  it("7日前の時刻を返す", () => {
    expect(fetchProblemsSince(NOW)).toBe("2026-12-03T09:00:00Z");
  });
});
