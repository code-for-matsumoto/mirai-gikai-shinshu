import { z } from "zod";
import type { DraftOutput } from "#src/features/ai-drafts/shared/utils/draft-output.ts";
import {
  EXPLANATION_LEVELS,
  type ExplanationLevel,
} from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { EXPLANATION_LEVEL_LABELS } from "#src/features/bill-explanations/shared/utils/explanation-labels.ts";
import { EVAL_THRESHOLDS } from "../data/explanation-eval-rules.ts";
import { EXPLANATION_JUDGE_RUBRIC } from "../data/explanation-judge-rubric.ts";
import type { EvalCheckResult, EvalJudgeScores } from "../types/eval-report.ts";
import type { ExplanationEvalCase } from "../types/explanation-eval-case.ts";
import { caseSourceTexts } from "./score-explanation-draft.ts";

/*
 * 解説の下書きを LLM に採点させるときの、本文の組み立てと、答えの形・確かめ方。
 * 呼び出しは server/explanation-draft-judge.ts。
 */

/** 採点の本文（呼び出しごと）と指示（固定）。 */
export type JudgePrompt = { instructions: string; prompt: string };

const judgeLevelSchema = z.object({
  unsupportedStatements: z
    .number()
    .int()
    .describe("出典で確かめられない記述の数"),
  numberErrors: z
    .number()
    .int()
    .describe("出典と食い違う数字・日付・名前・結果の数"),
  nonNeutralExpressions: z
    .number()
    .int()
    .describe("評価や立場が入った表現の数"),
  neutrality: z.number().int().describe("中立さ（1〜5）"),
  readability: z.number().int().describe("読みやすさ（1〜5）"),
});

/** 採点の答えの形。数と点だけ（理由の文を書かせない）。 */
export const judgeOutputSchema = z.object({
  standard: judgeLevelSchema.describe("ふつう"),
  detailed: judgeLevelSchema.describe("くわしく"),
});
export type JudgeOutput = z.infer<typeof judgeOutputSchema>;
export type JudgeLevelOutput = z.infer<typeof judgeLevelSchema>;

/** 属性の値に入れられるように、かぎかっこと改行を外す。 */
function attribute(value: string): string {
  return value.replace(/["\r\n]/g, " ").trim();
}

/**
 * 採点の本文を組み立てる。出典は、下書きを作ったときと同じ番号・同じ本文で渡す。
 */
export function buildExplanationJudgePrompt(
  evalCase: ExplanationEvalCase,
  draft: DraftOutput
): JudgePrompt {
  const sourceTexts = caseSourceTexts(evalCase);
  const blocks = [
    "次の出典と、2つの解説の下書きを読み、決まりに沿って採点してください。",
    "",
    `<出典 番号="0" 名前="議案の情報">`,
    sourceTexts[0],
    "</出典>",
  ];
  evalCase.sources.forEach(({ source }, index) => {
    blocks.push(
      "",
      `<出典 番号="${index + 1}" 名前="${attribute(source.title)}" 出した者="${attribute(source.publisher)}">`,
      sourceTexts[index + 1],
      "</出典>"
    );
  });
  for (const level of EXPLANATION_LEVELS) {
    const levelDraft = draft[level];
    blocks.push(
      "",
      `<解説 詳しさ="${EXPLANATION_LEVEL_LABELS[level]}" キー="${level}">`,
      `見出し: ${levelDraft.headline}`,
      `要約: ${levelDraft.summary}`,
      "本文:",
      levelDraft.body,
      "</解説>"
    );
  }
  return { instructions: EXPLANATION_JUDGE_RUBRIC, prompt: blocks.join("\n") };
}

export type JudgeCheckResult<Output = JudgeOutput> =
  | { ok: true; output: Output }
  | { ok: false; reason: string };

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/** 採点の答えを確かめる（形と、点が1〜5・数が0以上か）。 */
export function checkJudgeOutput(output: unknown): JudgeCheckResult {
  const parsed = judgeOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, reason: "採点の答えが決まった形になっていなかった" };
  }
  for (const level of EXPLANATION_LEVELS) {
    const scores = parsed.data[level];
    const valid =
      inRange(scores.neutrality, 1, 5) &&
      inRange(scores.readability, 1, 5) &&
      inRange(scores.unsupportedStatements, 0, Number.MAX_SAFE_INTEGER) &&
      inRange(scores.numberErrors, 0, Number.MAX_SAFE_INTEGER) &&
      inRange(scores.nonNeutralExpressions, 0, Number.MAX_SAFE_INTEGER);
    if (!valid) {
      return { ok: false, reason: "採点の点が決まった範囲の外だった" };
    }
  }
  return { ok: true, output: parsed.data };
}

/** 採点の点を、結果に残す形にする。 */
export function toJudgeScores(output: JudgeOutput): EvalJudgeScores[] {
  return EXPLANATION_LEVELS.map((level) => ({
    scope: level,
    scores: { ...output[level] },
  }));
}

/** 採点の点から、合否の確認を作る（落とした項目の一覧に出すため）。 */
export function judgeChecks(output: JudgeOutput): EvalCheckResult[] {
  const results: EvalCheckResult[] = [];
  const min = EVAL_THRESHOLDS.judgeMinScore;
  for (const level of EXPLANATION_LEVELS) {
    const scores: JudgeLevelOutput = output[level];
    const scope: ExplanationLevel = level;
    results.push(
      {
        id: "judge:unsupported-statements",
        aspect: "faithfulness",
        scope,
        passed: scores.unsupportedStatements === 0,
        description: "採点: 出典で確かめられない記述がない",
        value: scores.unsupportedStatements,
      },
      {
        id: "judge:number-errors",
        aspect: "numbers",
        scope,
        passed: scores.numberErrors === 0,
        description: "採点: 出典と食い違う数字・日付・名前・結果がない",
        value: scores.numberErrors,
      },
      {
        id: "judge:neutrality",
        aspect: "neutrality",
        scope,
        passed: scores.neutrality >= min,
        description: `採点: 中立さが${min}点以上`,
        value: scores.neutrality,
      },
      {
        id: "judge:readability",
        aspect: "readability",
        scope,
        passed: scores.readability >= min,
        description: `採点: 読みやすさが${min}点以上`,
        value: scores.readability,
      }
    );
  }
  return results;
}
