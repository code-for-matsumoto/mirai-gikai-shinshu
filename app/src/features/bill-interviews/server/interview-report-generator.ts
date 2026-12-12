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
import {
  INTERVIEW_REPORT_MAX_OUTPUT_TOKENS,
  INTERVIEW_REPORT_MODEL,
} from "../shared/types/interview-report-values.ts";
import type { InterviewReportPrompt } from "../shared/utils/build-interview-report-prompt.ts";
import { interviewReportOutputSchema } from "../shared/utils/interview-report-output.ts";

/**
 * 集計レポートを作る関数。テストでは、LLM を呼ばないものに差し替える。
 * output は、決まった形（interviewReportOutputSchema）のつもりのもの。形は呼び出し側で確かめる。
 * 結果の形は、解説の下書き（DraftGeneration）と同じ。失敗の reason には、こちらで決めた文と
 * エラーの種類だけを入れる（回答・プロンプト・モデルが返した本文を入れない）。
 */
export type InterviewReportGenerator = {
  modelId: AiModelId;
  generate: (prompt: InterviewReportPrompt) => Promise<DraftGeneration>;
};

/**
 * AI Gateway を通して、Claude に集計レポートを作らせる。
 * - 構造化出力（Output.object）で、全体のまとめ・主な声・分かれた点・注意を受け取る
 * - 推論は low（多くの回答から論点を拾い、少数の声を落とさずに並べるため、少しだけ考えさせる）
 * - やり直さない（SDK の中でも maxRetries 0。Workflow のステップもやり直さない。
 *   入力が大きいので、二重に費用をかけないため）
 */
export function createInterviewReportGenerator(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): InterviewReportGenerator {
  const modelId = INTERVIEW_REPORT_MODEL;
  return {
    modelId,
    generate: async (prompt) => {
      try {
        const result = await generateText({
          model: createLanguageModel(modelId, config, options),
          instructions: prompt.instructions,
          prompt: prompt.prompt,
          output: Output.object({ schema: interviewReportOutputSchema }),
          reasoning: "low",
          maxOutputTokens: INTERVIEW_REPORT_MAX_OUTPUT_TOKENS,
          maxRetries: 0,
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
