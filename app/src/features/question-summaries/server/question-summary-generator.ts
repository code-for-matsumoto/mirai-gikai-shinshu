import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import {
  type DraftGeneration,
  describeGenerationError,
} from "#src/features/ai-drafts/server/explanation-draft-generator.ts";
import { QUESTION_SUMMARY_MODEL } from "../shared/types/question-summary-values.ts";
import type { QuestionSummaryPrompt } from "../shared/utils/build-question-summary-prompt.ts";
import { questionSummaryOutputSchema } from "../shared/utils/question-summary-output.ts";

/**
 * 要約の下書きを作る関数。テストでは、LLM を呼ばないものに差し替える。
 * output は、決まった形（questionSummaryOutputSchema）のつもりのもの。形は呼び出し側で確かめる。
 * 結果の形は、解説の下書き（DraftGeneration）と同じ。失敗の reason には、こちらで決めた文と
 * エラーの種類だけを入れる。
 */
export type QuestionSummaryGenerator = {
  modelId: AiModelId;
  generate: (prompt: QuestionSummaryPrompt) => Promise<DraftGeneration>;
};

/** 出力の上限（推論の分を含む）。項目が12あっても入る長さ。 */
const MAX_OUTPUT_TOKENS = 16_000;

/**
 * AI Gateway を通して、Claude に要約の下書きを作らせる。
 * - 構造化出力（Output.object）で、項目ごとの要約と会議録の抜き出しを受け取る
 * - 推論は low（会議録の中を探して短くまとめる作業で、解説ほど組み立てを考えなくてよい）
 * - やり直しは SDK の中で1回まで（Workflow のステップはやり直さない）
 */
export function createQuestionSummaryGenerator(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): QuestionSummaryGenerator {
  const modelId = QUESTION_SUMMARY_MODEL;
  return {
    modelId,
    generate: async (prompt) => {
      try {
        const result = await generateText({
          model: createLanguageModel(modelId, config, options),
          instructions: prompt.instructions,
          prompt: prompt.prompt,
          output: Output.object({ schema: questionSummaryOutputSchema }),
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
