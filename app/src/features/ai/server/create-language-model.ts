/**
 * モデルの ID から、AI Gateway を通る Vercel AI SDK のモデルを作る。
 *
 *   const config = readAiGatewayConfig({ ...環境変数 });
 *   const { text } = await generateText({
 *     model: createLanguageModel("claude-haiku-5-5", config),
 *     prompt,
 *   });
 *
 * プロバイダ固有のツール（OpenAI の Web 検索など）が要るときは、
 * createOpenAIProvider・createAnthropicProvider でプロバイダを作り、
 * そこから `provider.tools.…` を使う。
 */
import { type AnthropicProvider, createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI, type OpenAIProvider } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import type { AiModelId } from "../shared/types/ai-model-values.ts";
import { getAiModelProvider } from "../shared/utils/ai-model.ts";
import {
  type AiGatewayConfig,
  resolveProviderSettings,
} from "./ai-gateway-settings.ts";

export type CreateProviderOptions = {
  /** テストで、外に出るリクエストを差し替えるときに渡す。 */
  fetch?: typeof globalThis.fetch;
};

export function createOpenAIProvider(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): OpenAIProvider {
  return createOpenAI({
    ...resolveProviderSettings(config, "openai"),
    fetch: options.fetch,
  });
}

export function createAnthropicProvider(
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): AnthropicProvider {
  return createAnthropic({
    ...resolveProviderSettings(config, "anthropic"),
    fetch: options.fetch,
  });
}

/**
 * OpenAI のモデルは Responses API（`openai(id)` の既定）で呼ぶ。
 */
export function createLanguageModel(
  modelId: AiModelId,
  config: AiGatewayConfig,
  options: CreateProviderOptions = {}
): LanguageModel {
  switch (getAiModelProvider(modelId)) {
    case "openai":
      return createOpenAIProvider(config, options)(modelId);
    case "anthropic":
      return createAnthropicProvider(config, options)(modelId);
  }
}
