import { generateText, NoObjectGeneratedError, Output } from "ai";
import { describeGenerationError } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import {
  type JudgePrompt,
  judgeOutputSchema,
} from "../shared/utils/explanation-judge.ts";

/**
 * 採点に使う既定のモデル。AI_MODELS から選ぶ。
 * Claude Sonnet 5.5 にした理由: 日本語の文の中立さ・読みやすさを見分けられ、Opus 5.5 の
 * 半分の単価で済む。下書きと同じモデルなので、自分の書いたものに甘くなるおそれがある。
 * 評価は「前の結果と比べて落ちていないか」を見るためのもので、採点のモデルを変えなければ
 * 比べられる。採点のモデルを変えたときは、前の結果と点数を比べない。
 */
export const AI_EVAL_JUDGE_MODEL = "claude-sonnet-5-5" satisfies AiModelId;

/** 採点の結果。失敗の reason は、こちらで決めた文とエラーの種類だけ。 */
export type JudgeGeneration =
  | { ok: true; output: unknown; usage: AiUsage }
  | { ok: false; reason: string; usage: AiUsage | null };

/** 採点する関数。テストでは、LLM を呼ばないものに差し替える。 */
export type ExplanationDraftJudge = {
  modelId: AiModelId;
  judge: (prompt: JudgePrompt) => Promise<JudgeGeneration>;
};

/** 出力の上限（推論の分を含む）。答えは数と点だけなので短い。 */
const MAX_OUTPUT_TOKENS = 8_000;

/**
 * AI Gateway を通して、LLM に採点させる。
 * - 構造化出力（Output.object）で、数と点だけを受け取る
 * - 推論は low（採点の安定と費用の釣り合い）
 */
export function createExplanationDraftJudge(
  config: AiGatewayConfig,
  modelId: AiModelId = AI_EVAL_JUDGE_MODEL,
  options: CreateProviderOptions = {}
): ExplanationDraftJudge {
  return {
    modelId,
    judge: async (prompt) => {
      try {
        const result = await generateText({
          model: createLanguageModel(modelId, config, options),
          instructions: prompt.instructions,
          prompt: prompt.prompt,
          output: Output.object({ schema: judgeOutputSchema }),
          reasoning: "low",
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          maxRetries: 1,
        });
        return {
          ok: true,
          output: result.output,
          usage: toAiUsage(result.usage),
        };
      } catch (error) {
        return {
          ok: false,
          reason: describeGenerationError(error),
          usage:
            NoObjectGeneratedError.isInstance(error) && error.usage
              ? toAiUsage(error.usage)
              : null,
        };
      }
    },
  };
}
