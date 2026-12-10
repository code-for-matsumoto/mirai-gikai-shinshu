import type { AiModelId } from "../shared/types/ai-model-values.ts";
import { getAiModelProvider } from "../shared/utils/ai-model.ts";
import { AI_ENV_NAMES, type AiEnv } from "./ai-gateway-settings.ts";

export type AiAvailability =
  | { available: true }
  | {
      available: false;
      /** 足りない環境変数の名前（値は入れない）。 */
      missing: string[];
    };

function isPresent(value: string | undefined): boolean {
  return value !== undefined && value.trim() !== "";
}

/**
 * このモデルを呼ぶための環境変数がそろっているか。そろっていなければ、足りない変数の
 * 名前を返す（管理画面に「設定されていない」と出すため）。呼び出しはしない。
 * Anthropic のワークスペースの ID は、キーの種類によって要らないので確かめない。
 */
export function checkAiAvailability(
  env: AiEnv,
  modelId: AiModelId
): AiAvailability {
  const provider = getAiModelProvider(modelId);
  const required = [
    AI_ENV_NAMES.gatewayId,
    AI_ENV_NAMES.gatewayToken,
    provider === "openai"
      ? AI_ENV_NAMES.openaiApiKey
      : AI_ENV_NAMES.anthropicApiKey,
  ];
  const missing = required.filter((name) => !isPresent(env[name]));
  return missing.length === 0
    ? { available: true }
    : { available: false, missing };
}
