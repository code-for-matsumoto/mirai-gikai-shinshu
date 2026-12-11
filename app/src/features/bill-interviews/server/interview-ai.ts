import { generateText, NoObjectGeneratedError, Output } from "ai";
import type { z } from "zod";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { describeChatError } from "#src/features/bill-chat/server/chat-answerer.ts";
import {
  INTERVIEW_MODEL,
  INTERVIEW_PILLAR_MODEL,
} from "../shared/types/interview-values.ts";
import type { InterviewPrompt } from "../shared/utils/build-interview-prompt.ts";
import {
  interviewModerationOutputSchema,
  interviewPillarOutputSchema,
  interviewQuestionOutputSchema,
  interviewSummaryOutputSchema,
} from "../shared/utils/interview-output.ts";
import {
  INTERVIEW_MODERATION_MAX_OUTPUT_TOKENS,
  INTERVIEW_PILLAR_MAX_OUTPUT_TOKENS,
  INTERVIEW_QUESTION_MAX_OUTPUT_TOKENS,
  INTERVIEW_SUMMARY_MAX_OUTPUT_TOKENS,
} from "../shared/utils/interview-settings.ts";

/**
 * LLM の1回の呼び出しの結果。output は、決まった形のつもりのもの（形は呼び出し側で
 * 確かめる）。失敗の kind は、こちらで作るエラーの種類だけ（プロバイダの文言や、
 * プロンプト・モデルが返した本文を入れない）。失敗しても、使った量が分かれば返す。
 */
export type InterviewAiResult =
  | { ok: true; output: unknown; usage: AiUsage | null }
  | { ok: false; kind: string; usage: AiUsage | null };

/**
 * AI インタビューの LLM の呼び出し。テストでは、LLM を呼ばないものに差し替える。
 * - nextQuestion・summarize・moderate は INTERVIEW_MODEL（modelId）
 * - suggestPillars は INTERVIEW_PILLAR_MODEL（pillarModelId）
 */
export type InterviewAi = {
  modelId: AiModelId;
  pillarModelId: AiModelId;
  nextQuestion: (
    prompt: InterviewPrompt,
    signal?: AbortSignal
  ) => Promise<InterviewAiResult>;
  summarize: (
    prompt: InterviewPrompt,
    signal?: AbortSignal
  ) => Promise<InterviewAiResult>;
  moderate: (prompt: InterviewPrompt) => Promise<InterviewAiResult>;
  suggestPillars: (prompt: InterviewPrompt) => Promise<InterviewAiResult>;
};

/** エラーから、記録に残してよい種類を作る（名前と HTTP の状態だけ）。 */
export function describeInterviewAiError(error: unknown): string {
  if (NoObjectGeneratedError.isInstance(error)) {
    return error.finishReason === "length"
      ? "NoObjectGeneratedError（長さの上限）"
      : "NoObjectGeneratedError";
  }
  return describeChatError(error);
}

type CallOptions = {
  modelId: AiModelId;
  schema: z.ZodType;
  maxOutputTokens: number;
  reasoning: "none" | "low";
};

/**
 * AI Gateway を通して、Claude に決まった形で答えさせる。
 * - 本文は Gateway のログに残さない（createLanguageModel が cf-aig-collect-log-payload: false を付ける）
 * - やり直しは SDK の中で1回まで（読む人が待っているので、長く待たせない。二重の費用も抑える）
 * - 失敗は、決まった種類の文だけにして返す（例外の文言には本文が入ることがあるため）
 */
async function callStructured(
  config: AiGatewayConfig,
  providerOptions: CreateProviderOptions,
  options: CallOptions,
  prompt: InterviewPrompt,
  signal?: AbortSignal
): Promise<InterviewAiResult> {
  try {
    const result = await generateText({
      model: createLanguageModel(options.modelId, config, providerOptions),
      instructions: prompt.instructions,
      messages: prompt.messages,
      output: Output.object({ schema: options.schema }),
      reasoning: options.reasoning,
      maxOutputTokens: options.maxOutputTokens,
      maxRetries: 1,
      abortSignal: signal,
    });
    return { ok: true, output: result.output, usage: toAiUsage(result.usage) };
  } catch (error) {
    return {
      ok: false,
      kind: describeInterviewAiError(error).slice(0, 100),
      usage:
        NoObjectGeneratedError.isInstance(error) && error.usage
          ? toAiUsage(error.usage)
          : null,
    };
  }
}

export function createInterviewAi(
  config: AiGatewayConfig,
  providerOptions: CreateProviderOptions = {}
): InterviewAi {
  const call = (
    options: CallOptions,
    prompt: InterviewPrompt,
    signal?: AbortSignal
  ) => callStructured(config, providerOptions, options, prompt, signal);
  return {
    modelId: INTERVIEW_MODEL,
    pillarModelId: INTERVIEW_PILLAR_MODEL,
    // 推論は使わない（短い出力なので、速さと費用を優先する。AI チャットと同じ）。
    nextQuestion: (prompt, signal) =>
      call(
        {
          modelId: INTERVIEW_MODEL,
          schema: interviewQuestionOutputSchema,
          maxOutputTokens: INTERVIEW_QUESTION_MAX_OUTPUT_TOKENS,
          reasoning: "none",
        },
        prompt,
        signal
      ),
    summarize: (prompt, signal) =>
      call(
        {
          modelId: INTERVIEW_MODEL,
          schema: interviewSummaryOutputSchema,
          maxOutputTokens: INTERVIEW_SUMMARY_MAX_OUTPUT_TOKENS,
          reasoning: "none",
        },
        prompt,
        signal
      ),
    moderate: (prompt) =>
      call(
        {
          modelId: INTERVIEW_MODEL,
          schema: interviewModerationOutputSchema,
          maxOutputTokens: INTERVIEW_MODERATION_MAX_OUTPUT_TOKENS,
          reasoning: "none",
        },
        prompt
      ),
    // 柱の案は質を優先し、推論を少しだけ使う。
    suggestPillars: (prompt) =>
      call(
        {
          modelId: INTERVIEW_PILLAR_MODEL,
          schema: interviewPillarOutputSchema,
          maxOutputTokens: INTERVIEW_PILLAR_MAX_OUTPUT_TOKENS,
          reasoning: "low",
        },
        prompt
      ),
  };
}
