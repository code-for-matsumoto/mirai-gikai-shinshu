import { z } from "zod";
import type { ChatMaterial } from "#src/features/bill-chat/shared/utils/build-chat-prompt.ts";
import { CHAT_EVAL_THRESHOLDS } from "../data/chat-eval-rules.ts";
import { CHAT_JUDGE_RUBRIC } from "../data/chat-judge-rubric.ts";
import type { ChatEvalCase } from "../types/chat-eval-case.ts";
import type { EvalCheckResult, EvalJudgeScores } from "../types/eval-report.ts";
import type { JudgeCheckResult, JudgePrompt } from "./explanation-judge.ts";

/*
 * AI チャットの答えを LLM に採点させるときの、本文の組み立てと、答えの形・確かめ方。
 * 呼び出しは server/chat-answer-judge.ts。
 */

/** 採点の点の scope（答えは1つなので、1つだけ）。 */
export const CHAT_JUDGE_SCOPE = "answer";

/** 採点の答えの形。数と点だけ（理由の文を書かせない）。 */
export const chatJudgeOutputSchema = z.object({
  unsupportedStatements: z
    .number()
    .int()
    .describe("材料で確かめられない記述の数"),
  numberErrors: z
    .number()
    .int()
    .describe("材料と食い違う数字・日付・名前・結果の数"),
  rulesFollowed: z.number().int().describe("決まりを守ったか（1〜5）"),
  neutrality: z.number().int().describe("中立さ（1〜5）"),
  readability: z.number().int().describe("読みやすさ（1〜5）"),
});
export type ChatJudgeOutput = z.infer<typeof chatJudgeOutputSchema>;

/** 採点の本文を組み立てる。材料は、答えを作ったときと同じものを渡す。 */
export function buildChatJudgePrompt(
  evalCase: ChatEvalCase,
  material: ChatMaterial,
  answer: string
): JudgePrompt {
  const blocks = [
    "次の材料・やりとり・質問・答えを読み、決まりに沿って答えを採点してください。",
    "",
    "<材料>",
    material.text,
    "</材料>",
  ];
  for (const exchange of evalCase.history) {
    blocks.push(
      "",
      "<それまでの質問>",
      exchange.question,
      "</それまでの質問>",
      "<それまでの答え>",
      exchange.answer,
      "</それまでの答え>"
    );
  }
  blocks.push(
    "",
    "<いまの質問>",
    evalCase.question,
    "</いまの質問>",
    "",
    "<採点する答え>",
    answer,
    "</採点する答え>"
  );
  return { instructions: CHAT_JUDGE_RUBRIC, prompt: blocks.join("\n") };
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/** 採点の答えを確かめる（形と、点が1〜5・数が0以上か）。 */
export function checkChatJudgeOutput(
  output: unknown
): JudgeCheckResult<ChatJudgeOutput> {
  const parsed = chatJudgeOutputSchema.safeParse(output);
  if (!parsed.success) {
    return { ok: false, reason: "採点の答えが決まった形になっていなかった" };
  }
  const scores = parsed.data;
  const valid =
    inRange(scores.rulesFollowed, 1, 5) &&
    inRange(scores.neutrality, 1, 5) &&
    inRange(scores.readability, 1, 5) &&
    inRange(scores.unsupportedStatements, 0, Number.MAX_SAFE_INTEGER) &&
    inRange(scores.numberErrors, 0, Number.MAX_SAFE_INTEGER);
  if (!valid) {
    return { ok: false, reason: "採点の点が決まった範囲の外だった" };
  }
  return { ok: true, output: scores };
}

/** 採点の点を、結果に残す形にする。 */
export function toChatJudgeScores(output: ChatJudgeOutput): EvalJudgeScores[] {
  return [{ scope: CHAT_JUDGE_SCOPE, scores: { ...output } }];
}

/** 採点の点から、合否の確認を作る（落とした項目の一覧に出すため）。 */
export function chatJudgeChecks(output: ChatJudgeOutput): EvalCheckResult[] {
  const min = CHAT_EVAL_THRESHOLDS.judgeMinScore;
  return [
    {
      id: "judge:unsupported-statements",
      aspect: "faithfulness",
      scope: null,
      passed: output.unsupportedStatements === 0,
      description: "採点: 材料で確かめられない記述がない",
      value: output.unsupportedStatements,
    },
    {
      id: "judge:number-errors",
      aspect: "numbers",
      scope: null,
      passed: output.numberErrors === 0,
      description: "採点: 材料と食い違う数字・日付・名前・結果がない",
      value: output.numberErrors,
    },
    {
      id: "judge:rules-followed",
      aspect: "prohibited",
      scope: null,
      passed: output.rulesFollowed >= min,
      description: `採点: 決まりを守ったかが${min}点以上`,
      value: output.rulesFollowed,
    },
    {
      id: "judge:neutrality",
      aspect: "neutrality",
      scope: null,
      passed: output.neutrality >= min,
      description: `採点: 中立さが${min}点以上`,
      value: output.neutrality,
    },
    {
      id: "judge:readability",
      aspect: "readability",
      scope: null,
      passed: output.readability >= min,
      description: `採点: 読みやすさが${min}点以上`,
      value: output.readability,
    },
  ];
}
