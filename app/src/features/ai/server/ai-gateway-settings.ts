/**
 * Cloudflare AI Gateway のプロバイダ別のネイティブ経路で LLM を呼ぶための、
 * URL・ヘッダー・キーの組み立て。外部に触らない純粋関数だけを置く。
 *
 * 値は環境変数（ローカルは app/.env、デプロイ先は Worker の secret）から読み、
 * pages/・routes/・workflows/ か scripts/ が `readAiGatewayConfig` に渡す。
 * src/ の中では process.env も Worker の env も読まない。
 *
 * エラーの文言には、変数の名前だけを入れ、値を入れない。
 */
import { CLOUDFLARE_ACCOUNT_ID } from "#src/lib/cloudflare-account.ts";
import type { AiProvider } from "../shared/types/ai-model-values.ts";

/** LLM の呼び出しに使う環境変数の名前。env.ts の宣言と合わせる。 */
export const AI_ENV_NAMES = {
  gatewayId: "CLOUDFLARE_AI_GATEWAY_ID",
  gatewayToken: "CLOUDFLARE_AI_GATEWAY_TOKEN",
  openaiApiKey: "OPENAI_API_KEY",
  anthropicApiKey: "ANTHROPIC_API_KEY",
  anthropicWorkspaceId: "ANTHROPIC_WORKSPACE_ID",
} as const;

type AiEnvName = (typeof AI_ENV_NAMES)[keyof typeof AI_ENV_NAMES];

/** 環境変数から読んだ値。足りないものは undefined のまま渡してよい。 */
export type AiEnv = Partial<Record<AiEnvName, string | undefined>>;

export type AiGatewayConfig = {
  accountId: string;
  gatewayId: string;
  /** AI Gateway の認証（cf-aig-authorization）に使うトークン。 */
  gatewayToken: string;
  openaiApiKey?: string;
  anthropicApiKey?: string;
  /**
   * Anthropic のキーがワークスペースに結びついていない種類のときに要る。
   * ないと Anthropic が 400 を返す。
   */
  anthropicWorkspaceId?: string;
};

export type ProviderSettings = {
  baseURL: string;
  apiKey: string;
  headers: Record<string, string>;
};

const AI_GATEWAY_ORIGIN = "https://gateway.ai.cloudflare.com";

/**
 * AI Gateway のヘッダー。
 * - cf-aig-collect-log-payload: false … Gateway のログに、リクエストと応答の
 *   本文を残さない（インタビューとチャットの本文を外に残さないため）。
 *   使用量・モデル・所要時間などの記録は残る。
 */
export const AI_GATEWAY_HEADER_NAMES = {
  authorization: "cf-aig-authorization",
  collectLogPayload: "cf-aig-collect-log-payload",
} as const;

function presentValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

/**
 * 環境変数の値から、AI Gateway の設定を作る。
 * Gateway の ID とトークンがなければ、欠けている変数の名前を並べてエラーにする。
 * プロバイダのキーは、そのプロバイダを使うときに確かめる（resolveProviderSettings）。
 */
export function readAiGatewayConfig(
  env: AiEnv,
  accountId: string = CLOUDFLARE_ACCOUNT_ID
): AiGatewayConfig {
  const gatewayId = presentValue(env[AI_ENV_NAMES.gatewayId]);
  const gatewayToken = presentValue(env[AI_ENV_NAMES.gatewayToken]);

  const missing: string[] = [];
  if (gatewayId === undefined) {
    missing.push(AI_ENV_NAMES.gatewayId);
  }
  if (gatewayToken === undefined) {
    missing.push(AI_ENV_NAMES.gatewayToken);
  }
  if (gatewayId === undefined || gatewayToken === undefined) {
    throw new Error(`LLM を呼ぶための環境変数がない: ${missing.join(", ")}`);
  }

  return {
    accountId,
    gatewayId,
    gatewayToken,
    openaiApiKey: presentValue(env[AI_ENV_NAMES.openaiApiKey]),
    anthropicApiKey: presentValue(env[AI_ENV_NAMES.anthropicApiKey]),
    anthropicWorkspaceId: presentValue(env[AI_ENV_NAMES.anthropicWorkspaceId]),
  };
}

/**
 * プロバイダ別のネイティブ経路の URL。各 SDK の baseURL に渡す。
 * SDK はこの後ろに API のパスを足す。
 * - OpenAI: …/openai/responses（SDK の既定の baseURL は …/v1 だが、Gateway の
 *   openai 経路は v1 を含めない）
 * - Anthropic: …/anthropic/v1/messages
 */
export function buildAiGatewayBaseUrl(
  config: Pick<AiGatewayConfig, "accountId" | "gatewayId">,
  provider: AiProvider
): string {
  const root = `${AI_GATEWAY_ORIGIN}/v1/${encodeURIComponent(config.accountId)}/${encodeURIComponent(config.gatewayId)}`;
  switch (provider) {
    case "openai":
      return `${root}/openai`;
    case "anthropic":
      return `${root}/anthropic/v1`;
  }
}

/** すべてのリクエストに付けるヘッダー。 */
export function buildAiGatewayHeaders(
  config: Pick<AiGatewayConfig, "gatewayToken" | "anthropicWorkspaceId">,
  provider: AiProvider
): Record<string, string> {
  const headers: Record<string, string> = {
    [AI_GATEWAY_HEADER_NAMES.authorization]: `Bearer ${config.gatewayToken}`,
    [AI_GATEWAY_HEADER_NAMES.collectLogPayload]: "false",
  };
  if (provider === "anthropic" && config.anthropicWorkspaceId !== undefined) {
    headers["anthropic-workspace-id"] = config.anthropicWorkspaceId;
  }
  return headers;
}

/**
 * プロバイダの SDK に渡す設定（baseURL・キー・ヘッダー）を作る。
 * そのプロバイダのキーがなければ、変数の名前を入れたエラーにする。
 */
export function resolveProviderSettings(
  config: AiGatewayConfig,
  provider: AiProvider
): ProviderSettings {
  const apiKey =
    provider === "openai" ? config.openaiApiKey : config.anthropicApiKey;
  if (apiKey === undefined) {
    const name =
      provider === "openai"
        ? AI_ENV_NAMES.openaiApiKey
        : AI_ENV_NAMES.anthropicApiKey;
    throw new Error(`LLM を呼ぶための環境変数がない: ${name}`);
  }
  return {
    baseURL: buildAiGatewayBaseUrl(config, provider),
    apiKey,
    headers: buildAiGatewayHeaders(config, provider),
  };
}
