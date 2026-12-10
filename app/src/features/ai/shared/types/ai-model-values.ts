/**
 * LLM のプロバイダとモデル。
 * 呼び出しはすべて Cloudflare AI Gateway のプロバイダ別のネイティブ経路を通す
 * （server/ai-gateway-settings.ts）。
 */

/** 使うプロバイダ。Google は、キーを用意したら足す。 */
export const AI_PROVIDERS = ["openai", "anthropic"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

/**
 * 使ってよいモデル。ここにないモデルは呼ばない。
 * 用途ごとに使うモデル（解説の下書き、チャットなど）は、この ID から選ぶ。
 * モデルを足すときは、プロバイダの API で ID が使えることを確かめてから足す。
 */
export const AI_MODELS = [
  { id: "gpt-5.4-mini", provider: "openai" },
  { id: "gpt-5.4", provider: "openai" },
  { id: "claude-haiku-5-5", provider: "anthropic" },
  { id: "claude-sonnet-5-5", provider: "anthropic" },
  { id: "claude-opus-5-5", provider: "anthropic" },
] as const satisfies readonly { id: string; provider: AiProvider }[];

export type AiModel = (typeof AI_MODELS)[number];
export type AiModelId = AiModel["id"];
