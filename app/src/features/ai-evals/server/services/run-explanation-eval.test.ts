import { describe, expect, it } from "vitest";
import type { ExplanationDraftGenerator } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import type { DraftPrompt } from "#src/features/ai-drafts/shared/utils/build-draft-prompt.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { EXPLANATION_EVAL_CASES } from "../../shared/data/explanation-eval-cases.ts";
import { evalReportSchema } from "../../shared/types/eval-report.ts";
import type { JudgePrompt } from "../../shared/utils/explanation-judge.ts";
import { GOOD_CASE_DAMAGES_DRAFT } from "../../shared/utils/fixtures/case-damages-drafts.ts";
import type { ExplanationDraftJudge } from "../explanation-draft-judge.ts";
import {
  EXPLANATION_EVAL_SUITE,
  runExplanationEval,
} from "./run-explanation-eval.ts";

// LLM は呼ばない。生成と採点を、決まったものを返す関数に差し替える。

const USAGE: AiUsage = {
  inputTokens: 1_000_000,
  outputTokens: 100_000,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 0,
};

/** Sonnet 5.5 の単価で、入力100万・出力10万トークンは $3。 */
const COST_PER_CALL = 3_000_000;

const CASES = EXPLANATION_EVAL_CASES.filter((evalCase) =>
  ["case-damages", "personnel-consent", "report-approval"].includes(evalCase.id)
);

function fakeGenerator(
  outputs: Record<string, unknown>
): ExplanationDraftGenerator & { prompts: DraftPrompt[] } {
  const prompts: DraftPrompt[] = [];
  return {
    modelId: "claude-sonnet-5-5",
    prompts,
    generate: async (prompt) => {
      prompts.push(prompt);
      const entry = Object.entries(outputs).find(([title]) =>
        prompt.prompt.includes(title)
      );
      const output = entry?.[1];
      if (output === "fail") {
        return {
          ok: false,
          reason: "LLM の呼び出しに失敗した（APICallError、HTTP 529）",
          usage: null,
        };
      }
      return { ok: true, output, usage: USAGE };
    },
  };
}

const JUDGE_OUTPUT = {
  standard: {
    unsupportedStatements: 0,
    numberErrors: 0,
    nonNeutralExpressions: 0,
    neutrality: 5,
    readability: 4,
  },
  detailed: {
    unsupportedStatements: 1,
    numberErrors: 0,
    nonNeutralExpressions: 0,
    neutrality: 5,
    readability: 5,
  },
};

function fakeJudge(
  output: unknown = JUDGE_OUTPUT
): ExplanationDraftJudge & { prompts: JudgePrompt[] } {
  const prompts: JudgePrompt[] = [];
  return {
    modelId: "claude-sonnet-5-5",
    prompts,
    judge: async (prompt) => {
      prompts.push(prompt);
      return { ok: true, output, usage: USAGE };
    },
  };
}

const NOW = () => new Date("2026-12-11T04:30:00.000Z");

describe("runExplanationEval", () => {
  it("ケースごとに下書きを作り、機械で確かめ、採点して、本文を含まない結果を返す", async () => {
    const generator = fakeGenerator({
      損害賠償の額を定めることについて: GOOD_CASE_DAMAGES_DRAFT,
      教育委員会の委員の任命について: { standard: "形が違う" },
      専決処分の承認を求めること: "fail",
    });
    const judge = fakeJudge();
    const done: string[] = [];
    const report = await runExplanationEval(CASES, {
      generator,
      judge,
      maxCostMicroUsd: null,
      now: NOW,
      onCaseDone: (caseReport, index, total) => {
        done.push(`${index + 1}/${total}:${caseReport.caseId}`);
      },
    });

    expect(evalReportSchema.parse(report)).toEqual(report);
    expect(report).toMatchObject({
      formatVersion: 1,
      suite: EXPLANATION_EVAL_SUITE,
      createdAt: "2026-12-11T04:30:00.000Z",
      models: { generator: "claude-sonnet-5-5", judge: "claude-sonnet-5-5" },
    });
    expect(report.fingerprints.prompt).toMatch(/^[0-9a-f]{12}$/);
    expect(report.fingerprints.rubric).toMatch(/^[0-9a-f]{12}$/);
    expect(report.fingerprints.cases).toMatch(/^[0-9a-f]{12}$/);
    expect(done).toEqual([
      "1/3:personnel-consent",
      "2/3:report-approval",
      "3/3:case-damages",
    ]);

    const [personnel, approval, damages] = report.cases;
    expect(personnel).toMatchObject({
      status: "output_invalid",
      failure: "出力が決まった形になっていなかった",
      checks: [],
      judge: null,
      costMicroUsd: { generation: COST_PER_CALL, judge: null },
    });
    expect(approval).toMatchObject({
      status: "generation_failed",
      failure: "LLM の呼び出しに失敗した（APICallError、HTTP 529）",
      costMicroUsd: { generation: null, judge: null },
    });
    expect(damages.status).toBe("scored");
    expect(damages.judge).toEqual([
      { scope: "standard", scores: JUDGE_OUTPUT.standard },
      { scope: "detailed", scores: JUDGE_OUTPUT.detailed },
    ]);
    // 機械の確認はすべて通り、採点で「くわしく」の出典にない記述が1つ落ちる。
    expect(
      damages.checks
        .filter((check) => !check.passed)
        .map((check) => `${check.scope}:${check.id}`)
    ).toEqual(["detailed:judge:unsupported-statements"]);
    expect(damages.costMicroUsd).toEqual({
      generation: COST_PER_CALL,
      judge: COST_PER_CALL,
    });

    // 採点は、形の通った下書きのときだけ呼ぶ。
    expect(generator.prompts).toHaveLength(3);
    expect(judge.prompts).toHaveLength(1);
    expect(judge.prompts[0].prompt).toContain(
      GOOD_CASE_DAMAGES_DRAFT.standard.headline
    );

    // 結果に、プロンプトと下書きの本文を入れない。
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(GOOD_CASE_DAMAGES_DRAFT.standard.headline);
    expect(serialized).not.toContain("道路にあいた穴");
    expect(serialized).not.toContain("312万4,000円を払います");
    expect(serialized).not.toContain("あなたは、長野県議会の議案");
  });

  it("採点しないときは、機械の確認だけにする", async () => {
    const report = await runExplanationEval(
      CASES.filter((evalCase) => evalCase.id === "case-damages"),
      {
        generator: fakeGenerator({
          損害賠償の額を定めることについて: GOOD_CASE_DAMAGES_DRAFT,
        }),
        judge: null,
        maxCostMicroUsd: null,
        now: NOW,
      }
    );
    expect(report.models.judge).toBeNull();
    expect(report.fingerprints.rubric).toBeNull();
    expect(report.cases[0]).toMatchObject({
      status: "scored",
      judge: null,
      judgeFailure: null,
    });
    expect(
      report.cases[0].checks.some((check) => check.id.startsWith("judge:"))
    ).toBe(false);
  });

  it("採点の答えの形が違えば、採点の失敗として残し、機械の確認は残す", async () => {
    const report = await runExplanationEval(
      CASES.filter((evalCase) => evalCase.id === "case-damages"),
      {
        generator: fakeGenerator({
          損害賠償の額を定めることについて: GOOD_CASE_DAMAGES_DRAFT,
        }),
        judge: fakeJudge({ standard: { neutrality: 9 } }),
        maxCostMicroUsd: null,
        now: NOW,
      }
    );
    expect(report.cases[0]).toMatchObject({
      status: "scored",
      judge: null,
      judgeFailure: "採点の答えが決まった形になっていなかった",
    });
    expect(report.cases[0].checks.length).toBeGreaterThan(0);
  });

  it("費用の目安が上限に達したら、残りのケースを呼ばない", async () => {
    const generator = fakeGenerator({
      損害賠償の額を定めることについて: GOOD_CASE_DAMAGES_DRAFT,
      教育委員会の委員の任命について: GOOD_CASE_DAMAGES_DRAFT,
      専決処分の承認を求めること: GOOD_CASE_DAMAGES_DRAFT,
    });
    const report = await runExplanationEval(CASES, {
      generator,
      judge: null,
      maxCostMicroUsd: COST_PER_CALL,
      now: NOW,
    });
    expect(generator.prompts).toHaveLength(1);
    expect(report.cases.map((entry) => entry.status)).toEqual([
      "scored",
      "skipped",
      "skipped",
    ]);
    expect(report.cases[1].failure).toBe("費用の上限に達したので呼ばなかった");
  });

  it("目印は、プロンプトやケースが同じなら同じで、一部のケースだけを流してもプロンプトの目印は変わらない", async () => {
    const run = (cases: typeof CASES) =>
      runExplanationEval(cases, {
        generator: fakeGenerator({}),
        judge: null,
        maxCostMicroUsd: 0,
        now: NOW,
      });
    const [all, again, one] = await Promise.all([
      run(CASES),
      run(CASES),
      run(CASES.slice(0, 1)),
    ]);
    expect(all.fingerprints).toEqual(again.fingerprints);
    expect(one.fingerprints.prompt).toBe(all.fingerprints.prompt);
    expect(one.fingerprints.cases).not.toBe(all.fingerprints.cases);
    expect(one.cases[0].fingerprint).toBe(all.cases[0].fingerprint);
    expect(all.cases[0].fingerprint).toMatch(/^[0-9a-f]{12}$/);
    expect(new Set(all.cases.map((entry) => entry.fingerprint)).size).toBe(3);
  });
});
