import type { EvalCaseReport, EvalReport } from "../../types/eval-report.ts";

/* 評価の結果の見本（テスト用）。数とこちらで決めた文だけで、本文は入っていない。 */

const USAGE = {
  inputTokens: 4_000,
  outputTokens: 6_000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 1_000,
};

function scoredCase(
  caseId: string,
  passed: Record<string, boolean>,
  neutrality: number
): EvalCaseReport {
  return {
    caseId,
    label: `${caseId} の説明`,
    fingerprint: `${caseId}-fp`,
    status: "scored",
    failure: null,
    checks: Object.entries(passed).map(([id, ok]) => ({
      id,
      aspect: id.startsWith("required") ? "required" : "neutrality",
      scope: "standard",
      passed: ok,
      description: `${id} の説明`,
      value: ok ? 0 : 1,
    })),
    judge: [
      {
        scope: "standard",
        scores: { neutrality, readability: 4, unsupportedStatements: 0 },
      },
    ],
    judgeFailure: null,
    usage: { generation: USAGE, judge: USAGE },
    costMicroUsd: { generation: 60_000, judge: 20_000 },
    durationMs: 30_000,
  };
}

export const PREVIOUS_REPORT: EvalReport = {
  formatVersion: 1,
  suite: "explanation-draft",
  createdAt: "2026-12-10T03:00:00.000Z",
  models: { generator: "claude-sonnet-5-5", judge: "claude-sonnet-5-5" },
  fingerprints: {
    prompt: "aaaaaaaaaaaa",
    rubric: "rrrrrrrrrrrr",
    cases: "cccc",
  },
  cases: [
    scoredCase(
      "case-a",
      { "required:amount": true, "neutrality:evaluative-terms": false },
      3
    ),
    scoredCase(
      "case-b",
      { "required:amount": true, "neutrality:evaluative-terms": true },
      5
    ),
  ],
};

export const CURRENT_REPORT: EvalReport = {
  ...PREVIOUS_REPORT,
  createdAt: "2026-12-11T04:30:00.000Z",
  fingerprints: { ...PREVIOUS_REPORT.fingerprints, prompt: "bbbbbbbbbbbb" },
  cases: [
    scoredCase(
      "case-a",
      { "required:amount": true, "neutrality:evaluative-terms": true },
      4
    ),
    scoredCase(
      "case-b",
      { "required:amount": false, "neutrality:evaluative-terms": true },
      5
    ),
    {
      ...scoredCase("case-c", {}, 0),
      status: "generation_failed",
      failure: "LLM の呼び出しに失敗した（APICallError、HTTP 529）",
      judge: null,
      usage: { generation: null, judge: null },
      costMicroUsd: { generation: null, judge: null },
    },
  ],
};
