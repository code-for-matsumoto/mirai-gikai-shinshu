import {
  EVAL_ASPECTS,
  type EvalAspect,
  type EvalCaseReport,
  type EvalReport,
} from "../types/eval-report.ts";

/*
 * 評価の結果のまとめ（件数・観点ごとの通った数・採点の平均・費用）。
 * どの評価の種類（解説の下書き・AI チャット）でも同じ形で数える。
 */

export type PassCount = { passed: number; total: number };

export type EvalCaseSummary = {
  checks: PassCount;
  byAspect: Record<EvalAspect, PassCount>;
  /** 採点の点の平均（scope をまたいで）。採点がなければ空。 */
  judge: Record<string, number>;
  costMicroUsd: number | null;
};

export type EvalSummary = {
  cases: number;
  scored: number;
  /** 生成に失敗した・形が違ったケースの数。 */
  failed: number;
  skipped: number;
  /** 採点に失敗したケースの数。 */
  judgeFailed: number;
  checks: PassCount;
  byAspect: Record<EvalAspect, PassCount>;
  /** 採点の点の平均（すべてのケース・scope をまたいで）。 */
  judge: Record<string, number>;
  costMicroUsd: { generation: number | null; judge: number | null };
  tokens: { input: number; output: number };
};

function emptyAspects(): Record<EvalAspect, PassCount> {
  return Object.fromEntries(
    EVAL_ASPECTS.map((aspect) => [aspect, { passed: 0, total: 0 }])
  ) as Record<EvalAspect, PassCount>;
}

function countChecks(reports: readonly EvalCaseReport[]): {
  checks: PassCount;
  byAspect: Record<EvalAspect, PassCount>;
} {
  const checks = { passed: 0, total: 0 };
  const byAspect = emptyAspects();
  for (const report of reports) {
    for (const check of report.checks) {
      checks.total += 1;
      byAspect[check.aspect].total += 1;
      if (check.passed) {
        checks.passed += 1;
        byAspect[check.aspect].passed += 1;
      }
    }
  }
  return { checks, byAspect };
}

/** 採点の点の平均（小数第2位まで）。 */
function averageJudge(
  reports: readonly EvalCaseReport[]
): Record<string, number> {
  const sums = new Map<string, { sum: number; count: number }>();
  for (const report of reports) {
    for (const entry of report.judge ?? []) {
      for (const [key, value] of Object.entries(entry.scores)) {
        const current = sums.get(key) ?? { sum: 0, count: 0 };
        sums.set(key, { sum: current.sum + value, count: current.count + 1 });
      }
    }
  }
  return Object.fromEntries(
    [...sums.entries()].map(([key, { sum, count }]) => [
      key,
      Math.round((sum / count) * 100) / 100,
    ])
  );
}

/** 足せる数だけ足す。1つも分からなければ null。 */
function sumKnown(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length === 0
    ? null
    : known.reduce((sum, value) => sum + value, 0);
}

export function summarizeEvalCase(report: EvalCaseReport): EvalCaseSummary {
  return {
    ...countChecks([report]),
    judge: averageJudge([report]),
    costMicroUsd: sumKnown([
      report.costMicroUsd.generation,
      report.costMicroUsd.judge,
    ]),
  };
}

export function summarizeEvalReport(report: EvalReport): EvalSummary {
  const { cases } = report;
  const tokens = { input: 0, output: 0 };
  for (const entry of cases) {
    for (const usage of [entry.usage.generation, entry.usage.judge]) {
      tokens.input += usage?.inputTokens ?? 0;
      tokens.output += usage?.outputTokens ?? 0;
    }
  }
  return {
    cases: cases.length,
    scored: cases.filter((entry) => entry.status === "scored").length,
    failed: cases.filter(
      (entry) =>
        entry.status === "generation_failed" ||
        entry.status === "output_invalid"
    ).length,
    skipped: cases.filter((entry) => entry.status === "skipped").length,
    judgeFailed: cases.filter((entry) => entry.judgeFailure !== null).length,
    ...countChecks(cases),
    judge: averageJudge(cases),
    costMicroUsd: {
      generation: sumKnown(cases.map((entry) => entry.costMicroUsd.generation)),
      judge: sumKnown(cases.map((entry) => entry.costMicroUsd.judge)),
    },
    tokens,
  };
}
