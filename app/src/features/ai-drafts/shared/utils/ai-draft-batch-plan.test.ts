import { describe, expect, it } from "vitest";
import {
  type AiDraftBatchCandidate,
  decideBatchContinuation,
  defaultBatchBillIds,
  estimateCostPerBill,
  isDefaultBatchTarget,
  judgeMaterialCoverage,
  resolveBatchTargets,
} from "./ai-draft-batch-plan.ts";

function candidate(
  id: number,
  overrides: Partial<AiDraftBatchCandidate> = {}
): AiDraftBatchCandidate {
  return {
    id,
    numberSeries: "governor",
    number: id,
    title: `架空の議案${id}`,
    hasExplanation: false,
    hasAiDraft: false,
    hasRunningDraft: false,
    ...overrides,
  };
}

describe("isDefaultBatchTarget", () => {
  it("解説も AI の下書きもなく、作っている最中でもない議案だけを選ぶ", () => {
    expect(isDefaultBatchTarget(candidate(1))).toBe(true);
    expect(isDefaultBatchTarget(candidate(1, { hasExplanation: true }))).toBe(
      false
    );
    expect(isDefaultBatchTarget(candidate(1, { hasAiDraft: true }))).toBe(
      false
    );
    expect(isDefaultBatchTarget(candidate(1, { hasRunningDraft: true }))).toBe(
      false
    );
  });
});

describe("defaultBatchBillIds", () => {
  it("番号の順に、上限まで選び、選べなかった数を返す", () => {
    const candidates = [
      candidate(3),
      candidate(1),
      candidate(2, { hasExplanation: true }),
      candidate(4),
      { ...candidate(5), numberSeries: "report" as const, number: 1 },
    ];
    expect(defaultBatchBillIds(candidates, 2)).toEqual({
      ids: [1, 3],
      overflow: 2,
    });
    // 知事提出の議案のあとに、報告が来る。
    expect(defaultBatchBillIds(candidates)).toEqual({
      ids: [1, 3, 4, 5],
      overflow: 0,
    });
  });
});

describe("resolveBatchTargets", () => {
  const candidates = [candidate(2), candidate(1), candidate(3)];

  it("選んだ議案を、番号の順に並べる", () => {
    expect(resolveBatchTargets(candidates, [3, 1])).toEqual({
      ok: true,
      billIds: [1, 3],
    });
  });

  it("会期にない議案があれば断る", () => {
    expect(resolveBatchTargets(candidates, [1, 99])).toEqual({
      ok: false,
      reason: "not_in_session",
    });
  });

  it("空・上限を超えたら断る", () => {
    expect(resolveBatchTargets(candidates, [])).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(resolveBatchTargets(candidates, [1, 2, 3], 2)).toEqual({
      ok: false,
      reason: "too_many",
    });
  });

  it("作っている最中の議案は断らない（Workflow が飛ばす）", () => {
    expect(
      resolveBatchTargets([candidate(1, { hasRunningDraft: true })], [1])
    ).toEqual({ ok: true, billIds: [1] });
  });
});

describe("estimateCostPerBill", () => {
  it("最近の実行の平均（切り上げ）を使う", () => {
    expect(estimateCostPerBill([40_000, 50_001], 80_000)).toEqual({
      microUsd: 45_001,
      basis: "recent",
      samples: 2,
    });
  });

  it("記録がなければ、決めておいた目安を使う", () => {
    expect(estimateCostPerBill([], 80_000)).toEqual({
      microUsd: 80_000,
      basis: "fallback",
      samples: 0,
    });
  });
});

describe("decideBatchContinuation", () => {
  it("止めるが押されていれば、費用より先に止める", () => {
    expect(
      decideBatchContinuation({
        stopRequested: true,
        spentMicroUsd: 10,
        limitMicroUsd: 1,
      })
    ).toBe("requested");
  });

  it("費用の目安が上限に達したら止める", () => {
    expect(
      decideBatchContinuation({
        stopRequested: false,
        spentMicroUsd: 5_000_000,
        limitMicroUsd: 5_000_000,
      })
    ).toBe("cost_limit");
    expect(
      decideBatchContinuation({
        stopRequested: false,
        spentMicroUsd: 4_999_999,
        limitMicroUsd: 5_000_000,
      })
    ).toBeNull();
  });
});

describe("judgeMaterialCoverage", () => {
  const claim = (sourceNumbers: number[], excerptFound: boolean) => ({
    statement: "記述",
    sourceNumbers,
    excerpt: "抜き出し",
    excerptFound,
  });

  it("資料を示した記述の抜き出しが資料にあれば「あり」", () => {
    expect(
      judgeMaterialCoverage([
        { claims: [claim([0], true)] },
        { claims: [claim([2], true), claim([1], false)] },
      ])
    ).toBe("found");
  });

  it("資料を示した記述はあるが、抜き出しが見つからなければ「要確認」", () => {
    expect(
      judgeMaterialCoverage([{ claims: [claim([1], false), claim([0], true)] }])
    ).toBe("cited_not_found");
    // 出典0と資料の両方を示した記述は、どちらにあったか分からないので数えない。
    expect(judgeMaterialCoverage([{ claims: [claim([0, 1], true)] }])).toBe(
      "cited_not_found"
    );
  });

  it("資料を示した記述がなければ「なし」", () => {
    expect(
      judgeMaterialCoverage([{ claims: [claim([0], true)] }, { claims: [] }])
    ).toBe("none");
  });
});
