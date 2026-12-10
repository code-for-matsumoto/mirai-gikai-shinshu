import { describe, expect, it } from "vitest";
import {
  assessCandidate,
  type BillCurrentValues,
  planCandidateApplication,
} from "./apply-change-candidates.ts";

function bill(overrides: Partial<BillCurrentValues> = {}): BillCurrentValues {
  return {
    id: 1,
    numberSeries: "governor",
    title: "令和8年度長野県一般会計補正予算（第5号）案",
    kind: "budget",
    kindSetManually: false,
    submittingCommittee: null,
    introducedOn: "2026-11-26",
    decidedOn: null,
    result: null,
    ...overrides,
  };
}

const DECISION = [
  { field: "decidedOn" as const, from: null, to: "2026-12-11" },
  { field: "result" as const, from: null, to: "passed_as_is" },
];

describe("assessCandidate", () => {
  it("変更前の値がいまの値と同じなら、反映できる", () => {
    expect(assessCandidate({ changes: DECISION }, bill())).toBe("ready");
  });

  it("いまの値が変更前と違えば（先に手で直されていれば）、反映しない", () => {
    expect(
      assessCandidate(
        { changes: DECISION },
        bill({ decidedOn: "2026-12-10", result: "passed" })
      )
    ).toBe("stale");
  });

  it("いまの値がすでに変更後と同じなら、反映済みとみなす", () => {
    expect(
      assessCandidate(
        { changes: DECISION },
        bill({ decidedOn: "2026-12-11", result: "passed_as_is" })
      )
    ).toBe("already_applied");
  });

  it("議決日だけを変える候補で、結果が空のままになるなら反映しない", () => {
    expect(
      assessCandidate(
        { changes: [{ field: "decidedOn", from: null, to: "2026-12-11" }] },
        bill()
      )
    ).toBe("invalid");
  });

  it("議決日が上程日より前になるなら反映しない", () => {
    expect(
      assessCandidate(
        {
          changes: [
            { field: "decidedOn", from: null, to: "2026-11-01" },
            { field: "result", from: null, to: "passed" },
          ],
        },
        bill()
      )
    ).toBe("invalid");
  });

  it("委員会提出でない議案に、提出した委員会を入れる候補は反映しない", () => {
    expect(
      assessCandidate(
        {
          changes: [
            {
              field: "submittingCommittee",
              from: null,
              to: "総務企画警察委員会",
            },
          ],
        },
        bill()
      )
    ).toBe("invalid");
  });
});

describe("planCandidateApplication", () => {
  it("反映できる候補は、変更前の値を条件にして、変更後の値で書き換える", () => {
    const plan = planCandidateApplication(
      [{ id: 10, billId: 1, changes: DECISION }],
      [bill()]
    );
    expect(plan.updates).toEqual([
      {
        candidateId: 10,
        billId: 1,
        values: { decidedOn: "2026-12-11", result: "passed_as_is" },
        guards: { decidedOn: null, result: null },
        expected: { decidedOn: "2026-12-11", result: "passed_as_is" },
      },
    ]);
    expect(plan.stale).toEqual([]);
  });

  it("候補を状態ごとに分ける", () => {
    const plan = planCandidateApplication(
      [
        { id: 10, billId: 1, changes: DECISION },
        { id: 11, billId: 2, changes: DECISION },
        { id: 12, billId: 3, changes: DECISION },
        {
          id: 13,
          billId: 4,
          changes: [{ field: "decidedOn", from: null, to: "2026-12-11" }],
        },
        { id: 14, billId: 99, changes: DECISION },
      ],
      [
        bill({ id: 1 }),
        bill({ id: 2, decidedOn: "2026-12-10", result: "passed" }),
        bill({ id: 3, decidedOn: "2026-12-11", result: "passed_as_is" }),
        bill({ id: 4 }),
      ]
    );
    expect(plan.updates.map((update) => update.candidateId)).toEqual([10]);
    expect(plan.stale).toEqual([11]);
    expect(plan.alreadyApplied).toEqual([
      {
        candidateId: 12,
        billId: 3,
        expected: { decidedOn: "2026-12-11", result: "passed_as_is" },
      },
    ]);
    expect(plan.invalid).toEqual([13]);
    expect(plan.missing).toEqual([14]);
  });

  it("件名が変わり、種類を手で直していなければ、種類を判断し直す", () => {
    const changes = [
      {
        field: "title" as const,
        from: "令和8年度長野県一般会計補正予算（第5号）案",
        to: "長野県税条例の一部を改正する条例案",
      },
    ];
    expect(
      planCandidateApplication([{ id: 1, billId: 1, changes }], [bill()])
        .updates[0].values
    ).toEqual({
      title: "長野県税条例の一部を改正する条例案",
      kind: "ordinance",
    });
    expect(
      planCandidateApplication(
        [{ id: 1, billId: 1, changes }],
        [bill({ kindSetManually: true })]
      ).updates[0].values
    ).toEqual({ title: "長野県税条例の一部を改正する条例案" });
  });

  it("1つの議案に候補が2つあれば、2つ目は反映しない", () => {
    const plan = planCandidateApplication(
      [
        { id: 1, billId: 1, changes: DECISION },
        { id: 2, billId: 1, changes: DECISION },
      ],
      [bill()]
    );
    expect(plan.updates.map((update) => update.candidateId)).toEqual([1]);
    expect(plan.missing).toEqual([2]);
  });
});
