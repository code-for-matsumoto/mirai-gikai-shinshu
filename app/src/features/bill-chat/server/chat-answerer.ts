import { APICallError, RetryError, streamText } from "ai";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  type CreateProviderOptions,
  createLanguageModel,
} from "#src/features/ai/server/create-language-model.ts";
import { toAiUsage } from "#src/features/ai/server/to-ai-usage.ts";
import type { AiModelId } from "#src/features/ai/shared/types/ai-model-values.ts";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { CHAT_MODEL } from "../shared/types/chat-values.ts";
import type { ChatPrompt } from "../shared/utils/build-chat-prompt.ts";
import { CHAT_MAX_OUTPUT_TOKENS } from "../shared/utils/chat-settings.ts";

/**
 * 答えの流れの1つの出来事。本文は text だけに入る。
 * error の kind は、こちらで作るエラーの種類（プロバイダの文言や本文を入れない）。
 */
export type ChatAnswerEvent =
  | { type: "text"; text: string }
  | { type: "finish"; truncated: boolean; usage: AiUsage | null }
  | { type: "error"; kind: string }
  | { type: "aborted" };

/**
 * 答えを作る関数。テストでは、LLM を呼ばないものに差し替える。
 * signal が中止されたら、LLM の呼び出しを止め、aborted で終える。
 */
export type ChatAnswerer = {
  modelId: AiModelId;
  answer: (
    prompt: ChatPrompt,
    signal: AbortSignal
  ) => AsyncIterable<ChatAnswerEvent>;
};

/** エラーから、記録に残してよい種類を作る（名前と HTTP の状態だけ）。 */
export function describeChatError(error: unknown): string {
  // やり直したあとの失敗は、最後の失敗の種類にする。
  if (RetryError.isInstance(error)) {
    return describeChatError(error.lastError);
  }
  if (APICallError.isInstance(error)) {
    return error.statusCode === undefined
      ? error.name
      : `${error.name}（HTTP ${error.statusCode}）`;
  }
  return error instanceof Error ? error.name : typeof error;
}

/**
 * AI Gateway を通して、Claude に答えをストリーミングで作らせる。
 * - 推論（thinking）は使わない（reasoning: "none"。短い答えなので、速さと費用を優先する）
 * - やり直しは SDK の中で1回まで（読む人が待っているので、長く待たせない）
 * - onError を必ず渡す。既定の onError はエラーをそのまま console.error に出し、
 *   エラーにはリクエストの本文（質問と材料）が入っていることがあるため
 */
export function createChatAnswerer(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): ChatAnswerer {
  const modelId = CHAT_MODEL;
  return {
    modelId,
    answer: async function* (prompt, signal) {
      let failed: string | null = null;
      try {
        const result = streamText({
          model: createLanguageModel(modelId, config, options),
          instructions: prompt.instructions,
          messages: prompt.messages,
          // 推論を止める。指定しないと、モデルが推論に出力の上限の大半を使い、
          // 答えが途中で切れることがある（評価で、800トークンのうち709を推論に使った）。
          reasoning: "none",
          maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS,
          maxRetries: 1,
          abortSignal: signal,
          onError: () => {
            // 出来事の流れ（error）で受け取る。ここでは何も出さない。
          },
        });
        for await (const part of result.stream) {
          switch (part.type) {
            case "text-delta":
              if (part.text !== "") {
                yield { type: "text", text: part.text };
              }
              break;
            case "error":
              failed ??= describeChatError(part.error);
              break;
            case "abort":
              yield { type: "aborted" };
              return;
            case "finish":
              if (failed !== null || part.finishReason === "error") {
                yield { type: "error", kind: failed ?? "finish_error" };
                return;
              }
              yield {
                type: "finish",
                truncated: part.finishReason === "length",
                usage: toAiUsage(part.totalUsage),
              };
              return;
          }
        }
        if (signal.aborted) {
          yield { type: "aborted" };
          return;
        }
        yield { type: "error", kind: failed ?? "no_finish" };
      } catch (error) {
        if (signal.aborted) {
          yield { type: "aborted" };
          return;
        }
        yield { type: "error", kind: describeChatError(error) };
      }
    },
  };
}
