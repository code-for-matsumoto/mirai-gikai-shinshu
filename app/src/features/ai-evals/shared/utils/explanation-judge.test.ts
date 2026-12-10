import { describe, expect, it } from "vitest";
import { EXPLANATION_EVAL_CASES } from "../data/explanation-eval-cases.ts";
import { EXPLANATION_JUDGE_RUBRIC } from "../data/explanation-judge-rubric.ts";
import {
  buildExplanationJudgePrompt,
  checkJudgeOutput,
  type JudgeOutput,
  judgeChecks,
  toJudgeScores,
} from "./explanation-judge.ts";
import { GOOD_CASE_DAMAGES_DRAFT } from "./fixtures/case-damages-drafts.ts";

const CASE_DAMAGES = EXPLANATION_EVAL_CASES.find(
  (evalCase) => evalCase.id === "case-damages"
);
if (!CASE_DAMAGES) {
  throw new Error("ケースがない");
}

const OUTPUT: JudgeOutput = {
  standard: {
    unsupportedStatements: 0,
    numberErrors: 0,
    nonNeutralExpressions: 0,
    neutrality: 5,
    readability: 4,
  },
  detailed: {
    unsupportedStatements: 2,
    numberErrors: 1,
    nonNeutralExpressions: 1,
    neutrality: 3,
    readability: 5,
  },
};

describe("buildExplanationJudgePrompt", () => {
  it("固定の採点の基準と、出典・2つの解説を渡す", () => {
    const prompt = buildExplanationJudgePrompt(
      CASE_DAMAGES,
      GOOD_CASE_DAMAGES_DRAFT
    );
    expect(prompt.instructions).toBe(EXPLANATION_JUDGE_RUBRIC);
    expect(prompt.prompt).toContain(`<出典 番号="0" 名前="議案の情報">`);
    expect(prompt.prompt).toContain(
      `<出典 番号="1" 名前="知事の議案説明要旨（損害賠償の部分）" 出した者="長野県">`
    );
    expect(prompt.prompt).toContain("312万4,000円を払います");
    expect(prompt.prompt).toContain(`<解説 詳しさ="ふつう" キー="standard">`);
    expect(prompt.prompt).toContain(`<解説 詳しさ="くわしく" キー="detailed">`);
    expect(prompt.prompt).toContain(
      `見出し: ${GOOD_CASE_DAMAGES_DRAFT.standard.headline}`
    );
  });
});

describe("checkJudgeOutput", () => {
  it("決まった形で、範囲の中の点なら通す", () => {
    expect(checkJudgeOutput(OUTPUT)).toEqual({ ok: true, output: OUTPUT });
  });

  it("形が違えば失敗にする", () => {
    expect(checkJudgeOutput({ standard: OUTPUT.standard })).toEqual({
      ok: false,
      reason: "採点の答えが決まった形になっていなかった",
    });
  });

  it("点が1〜5の外、数が負なら失敗にする", () => {
    expect(
      checkJudgeOutput({
        ...OUTPUT,
        detailed: { ...OUTPUT.detailed, neutrality: 6 },
      })
    ).toEqual({ ok: false, reason: "採点の点が決まった範囲の外だった" });
    expect(
      checkJudgeOutput({
        ...OUTPUT,
        standard: { ...OUTPUT.standard, numberErrors: -1 },
      })
    ).toMatchObject({ ok: false });
  });
});

describe("toJudgeScores", () => {
  it("詳しさごとの点にする", () => {
    expect(toJudgeScores(OUTPUT)).toEqual([
      { scope: "standard", scores: OUTPUT.standard },
      { scope: "detailed", scores: OUTPUT.detailed },
    ]);
  });
});

describe("judgeChecks", () => {
  it("点から合否を作る（数は0で通り、点は4以上で通る）", () => {
    const checks = judgeChecks(OUTPUT);
    expect(
      checks.filter((check) => !check.passed).map((check) => check.id)
    ).toEqual([
      "judge:unsupported-statements",
      "judge:number-errors",
      "judge:neutrality",
    ]);
    expect(checks.filter((check) => check.scope === "standard")).toHaveLength(
      4
    );
    expect(
      checks.find(
        (check) =>
          check.scope === "detailed" &&
          check.id === "judge:unsupported-statements"
      )
    ).toMatchObject({ aspect: "faithfulness", value: 2 });
  });
});
