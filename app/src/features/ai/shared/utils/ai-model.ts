import {
  AI_MODELS,
  type AiModelId,
  type AiProvider,
} from "../types/ai-model-values.ts";

export function isAiModelId(value: string): value is AiModelId {
  return AI_MODELS.some((model) => model.id === value);
}

/** モデルの ID から、そのモデルを提供するプロバイダを返す。 */
export function getAiModelProvider(modelId: AiModelId): AiProvider {
  const model = AI_MODELS.find((candidate) => candidate.id === modelId);
  if (model === undefined) {
    // 型で AiModelId に絞っているので、ふつうは通らない。
    throw new Error(`知らないモデルの ID: ${modelId}`);
  }
  return model.provider;
}
