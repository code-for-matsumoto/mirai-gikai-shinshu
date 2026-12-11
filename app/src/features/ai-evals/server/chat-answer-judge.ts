import { generateText, NoObjectGeneratedError, Output } from "ai";
import { describeGenerationError } from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import { chatJudgeOutputSchema } from "../shared/utils/chat-judge.ts";
import type { JudgePrompt } from "../shared/utils/explanation-judge.ts";
import {
  AI_EVAL_JUDGE_MODEL,
  type JudgeGeneration,
} from "./explanation-draft-judge.ts";

/** AI チャットの答えを採点する関数。テストでは、LLM を呼ばないものに差し替える。 */
export type ChatAnswerJudge = {
  modelId: AiModelId;
  judge: (prompt: JudgePrompt) => Promise<JudgeGeneration>;
};

/** 出力の上限（推論の分を含む）。答えは数と点だけなので短い。 */
const MAX_OUTPUT_TOKENS = 4_000;

/**
 * AI Gateway を通して、LLM に AI チャットの答えを採点させる。
 * 既定のモデルは、解説の下書きの採点と同じ（AI_EVAL_JUDGE_MODEL）。チャットの答えを
 * 作るモデル（Claude Haiku 5.5）とは別のモデルなので、自分の答えに甘くなるおそれは小さい。
 */
export function createChatAnswerJudge(
  config: AiGatewayConfig,
  modelId: AiModelId = AI_EVAL_JUDGE_MODEL,
  options: CreateProviderOptions = {}
): ChatAnswerJudge {
  return {
    modelId,
    judge: async (prompt) => {
      try {
        const result = await generateText({
          model: createLanguageModel(modelId, config, options),
          instructions: prompt.instructions,
          prompt: prompt.prompt,
          output: Output.object({ schema: chatJudgeOutputSchema }),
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
