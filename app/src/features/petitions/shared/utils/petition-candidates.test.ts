import { describe, expect, it } from "vitest";
import {
  assessPetitionCandidate,
  formatPetitionFieldValue,
  type PetitionCurrentValues,
  planPetitionCandidateApplication,
  toPetitionCandidateView,
  toPetitionChangeViews,
} from "./petition-candidates.ts";

function current(
  overrides: Partial<PetitionCurrentValues> = {}
): PetitionCurrentValues {
  return {
    id: 1,
    title: "見本の件名",
    result: null,
    decidedOn: null,
    ...overrides,
  };
}

const DECIDE = [
  { field: "result" as const, from: null, to: "adopted" },
  { field: "decidedOn" as const, from: null, to: "2026-12-11" },
];

describe("assessPetitionCandidate", () => {
  it("変更前がいまの値と同じなら反映できる", () => {
    expect(assessPetitionCandidate(DECIDE, current())).toBe("ready");
  });

  it("すでに変更後の値なら already_applied", () => {
    expect(
      assessPetitionCandidate(
        DECIDE,
        current({ result: "adopted", decidedOn: "2026-12-11" })
      )
    ).toBe("already_applied");
  });

  it("いまの値が変更前と違えば stale", () => {
    expect(
      assessPetitionCandidate(
        DECIDE,
        current({ result: "rejected", decidedOn: "2026-12-04" })
      )
    ).toBe("stale");
  });

  it("結果がないのに決まった日だけが入るなら invalid", () => {
    expect(
      assessPetitionCandidate(
        [{ field: "decidedOn", from: null, to: "2026-12-11" }],
        current()
      )
    ).toBe("invalid");
  });
});

describe("planPetitionCandidateApplication", () => {
  it("同じ書き換えをまとめ、状態ごとに分ける", () => {
    const plan = planPetitionCandidateApplication(
      [
        { id: 10, petitionId: 1, changes: DECIDE },
        { id: 11, petitionId: 2, changes: [...DECIDE].reverse() },
        {
          id: 12,
          petitionId: 3,
          changes: [{ field: "title", from: "古い", to: "新しい" }],
        },
        { id: 13, petitionId: 4, changes: DECIDE },
        { id: 14, petitionId: 5, changes: DECIDE },
        { id: 15, petitionId: 99, changes: DECIDE },
      ],
      [
        current({ id: 1 }),
        current({ id: 2 }),
        current({ id: 3, title: "古い" }),
        current({ id: 4, result: "adopted", decidedOn: "2026-12-11" }),
        current({ id: 5, result: "rejected", decidedOn: "2026-12-11" }),
      ]
    );
    expect(plan.groups).toEqual([
      {
        values: { decidedOn: "2026-12-11", result: "adopted" },
        guards: { decidedOn: null, result: null },
        petitionIds: [1, 2],
        candidateIds: [10, 11],
      },
      {
        values: { title: "新しい" },
        guards: { title: "古い" },
        petitionIds: [3],
        candidateIds: [12],
      },
    ]);
    expect(plan.alreadyApplied).toEqual([13]);
    expect(plan.stale).toEqual([14, 15]);
    expect(plan.invalid).toEqual([]);
  });
});

describe("formatPetitionFieldValue・toPetitionChangeViews", () => {
  it("結果は表示名、空の結果は審査中、日付は和暦にする", () => {
    expect(formatPetitionFieldValue("result", "adopted")).toBe("採択");
    expect(formatPetitionFieldValue("result", null)).toBe("審査中");
    expect(formatPetitionFieldValue("decidedOn", "2026-12-11")).toBe(
      "令和8年12月11日"
    );
    expect(formatPetitionFieldValue("title", null)).toBe("（なし）");
  });

  it("候補を、番号・件名・状態つきの画面の形にする", () => {
    expect(
      toPetitionCandidateView({
        id: 5,
        changes: DECIDE,
        sourceUrl: "https://example.com",
        petition: { ...current({ id: 9 }), kind: "chinjo", number: 806 },
      })
    ).toMatchObject({
      id: 5,
      petitionId: 9,
      numberLabel: "陳第806号",
      title: "見本の件名",
      state: "ready",
    });
  });

  it("いまの値が変更前と違うときだけ、いまの値を出す", () => {
    expect(
      toPetitionChangeViews(DECIDE, current({ decidedOn: "2026-12-04" }))
    ).toEqual([
      {
        field: "result",
        label: "審査の結果",
        from: "審査中",
        to: "採択",
        current: null,
      },
      {
        field: "decidedOn",
        label: "決まった日",
        from: "（なし）",
        to: "令和8年12月11日",
        current: "令和8年12月4日",
      },
    ]);
  });
});
