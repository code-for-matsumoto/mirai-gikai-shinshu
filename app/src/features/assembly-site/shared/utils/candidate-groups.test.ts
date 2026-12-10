import { describe, expect, it } from "vitest";
import {
  type CandidateSource,
  groupCandidatesBySession,
  toCandidateView,
} from "./candidate-groups.ts";

function source(
  id: number,
  sessionMonth: number,
  bill: Partial<CandidateSource["bill"]> = {}
): CandidateSource {
  return {
    id,
    changes: [
      { field: "decidedOn", from: null, to: "2026-12-11" },
      { field: "result", from: null, to: "passed_as_is" },
    ],
    sourceUrl: "https://www.pref.nagano.lg.jp/gikai/example.html",
    detectedAt: "2026-12-11T08:00:00Z",
    resolvedAt: null,
    bill: {
      id: id * 10,
      numberSeries: "governor",
      number: id,
      title: `議案${id}`,
      kind: "budget",
      kindSetManually: false,
      submittingCommittee: null,
      introducedOn: "2026-11-26",
      decidedOn: null,
      result: null,
      publishStatus: "published",
      ...bill,
    },
    session: {
      id: sessionMonth,
      kind: "regular",
      year: 2026,
      month: sessionMonth,
    },
  };
}

describe("toCandidateView", () => {
  it("変更前・変更後を表示用の文にし、反映できるかを付ける", () => {
    expect(toCandidateView(source(1, 11))).toMatchObject({
      id: 1,
      billId: 10,
      billNumber: "第1号",
      state: "ready",
      changes: [
        {
          label: "議決日",
          from: "（なし）",
          to: "令和8年12月11日",
          current: null,
        },
        {
          label: "議決の結果",
          from: "（なし）",
          to: "原案可決",
          current: null,
        },
      ],
    });
  });

  it("いまの値が変更前と違えば、いまの値を出す", () => {
    const view = toCandidateView(
      source(1, 11, { decidedOn: "2026-12-10", result: "passed" })
    );
    expect(view.state).toBe("stale");
    expect(view.changes.map((change) => change.current)).toEqual([
      "令和8年12月10日",
      "可決",
    ]);
  });
});

describe("groupCandidatesBySession", () => {
  it("会期ごとにまとめ、反映できる数を数える", () => {
    const groups = groupCandidatesBySession([
      source(1, 11),
      source(2, 11, { decidedOn: "2026-12-10", result: "passed" }),
      source(3, 9),
    ]);
    expect(
      groups.map((group) => ({
        name: group.sessionName,
        ids: group.candidates.map((candidate) => candidate.id),
        applicable: group.applicable,
      }))
    ).toEqual([
      { name: "令和8年11月定例会", ids: [1, 2], applicable: 1 },
      { name: "令和8年9月定例会", ids: [3], applicable: 1 },
    ]);
  });
});
