import { describe, expect, it } from "vitest";
import {
  type AiGatewayConfig,
  buildAiGatewayBaseUrl,
  buildAiGatewayHeaders,
  readAiGatewayConfig,
  resolveProviderSettings,
} from "./ai-gateway-settings.ts";

const config: AiGatewayConfig = {
  accountId: "account-1",
  gatewayId: "gateway-1",
  gatewayToken: "gateway-token",
  openaiApiKey: "openai-key",
  anthropicApiKey: "anthropic-key",
  anthropicWorkspaceId: "workspace-1",
};

describe("readAiGatewayConfig", () => {
  it("環境変数の値から設定を作る", () => {
    expect(
      readAiGatewayConfig(
        {
          CLOUDFLARE_AI_GATEWAY_ID: "gateway-1",
          CLOUDFLARE_AI_GATEWAY_TOKEN: "gateway-token",
          OPENAI_API_KEY: "openai-key",
          ANTHROPIC_API_KEY: "anthropic-key",
          ANTHROPIC_WORKSPACE_ID: "workspace-1",
        },
        "account-1"
      )
    ).toEqual(config);
  });

  it("アカウントの ID を省くと、Code for Matsumoto のものを使う", () => {
    const result = readAiGatewayConfig({
      CLOUDFLARE_AI_GATEWAY_ID: "gateway-1",
      CLOUDFLARE_AI_GATEWAY_TOKEN: "gateway-token",
    });
    expect(result.accountId).toBe("acd3d33016372d50abaab9d692876781");
  });

  it("プロバイダのキーはなくてもよい。空文字はないものとして扱う", () => {
    const result = readAiGatewayConfig({
      CLOUDFLARE_AI_GATEWAY_ID: "gateway-1",
      CLOUDFLARE_AI_GATEWAY_TOKEN: "gateway-token",
      OPENAI_API_KEY: "  ",
    });
    expect(result.openaiApiKey).toBeUndefined();
    expect(result.anthropicApiKey).toBeUndefined();
    expect(result.anthropicWorkspaceId).toBeUndefined();
  });

  it("Gateway の ID とトークンがなければ、欠けている変数の名前を並べる", () => {
    expect(() => readAiGatewayConfig({})).toThrow(
      "CLOUDFLARE_AI_GATEWAY_ID, CLOUDFLARE_AI_GATEWAY_TOKEN"
    );
    expect(() =>
      readAiGatewayConfig({ CLOUDFLARE_AI_GATEWAY_ID: "gateway-1" })
    ).toThrow(/: CLOUDFLARE_AI_GATEWAY_TOKEN$/);
  });

  it("エラーの文言に値を入れない", () => {
    expect(() =>
      readAiGatewayConfig({ CLOUDFLARE_AI_GATEWAY_TOKEN: "secret-token" })
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("secret-token"),
      })
    );
  });
});

describe("buildAiGatewayBaseUrl", () => {
  it("OpenAI は …/openai（v1 を含めない）", () => {
    expect(buildAiGatewayBaseUrl(config, "openai")).toBe(
      "https://gateway.ai.cloudflare.com/v1/account-1/gateway-1/openai"
    );
  });

  it("Anthropic は …/anthropic/v1", () => {
    expect(buildAiGatewayBaseUrl(config, "anthropic")).toBe(
      "https://gateway.ai.cloudflare.com/v1/account-1/gateway-1/anthropic/v1"
    );
  });

  it("ID に URL で特別な意味を持つ文字があれば、エスケープする", () => {
    expect(
      buildAiGatewayBaseUrl({ accountId: "a/b", gatewayId: "c?d" }, "anthropic")
    ).toBe("https://gateway.ai.cloudflare.com/v1/a%2Fb/c%3Fd/anthropic/v1");
  });
});

describe("buildAiGatewayHeaders", () => {
  it("Gateway の認証と、本文をログに残さない指定を付ける", () => {
    expect(buildAiGatewayHeaders(config, "openai")).toEqual({
      "cf-aig-authorization": "Bearer gateway-token",
      "cf-aig-collect-log-payload": "false",
    });
  });

  it("Anthropic には、ワークスペースの ID も付ける", () => {
    expect(buildAiGatewayHeaders(config, "anthropic")).toEqual({
      "cf-aig-authorization": "Bearer gateway-token",
      "cf-aig-collect-log-payload": "false",
      "anthropic-workspace-id": "workspace-1",
    });
  });

  it("ワークスペースの ID がなければ、そのヘッダーは付けない", () => {
    expect(
      buildAiGatewayHeaders(
        { ...config, anthropicWorkspaceId: undefined },
        "anthropic"
      )
    ).not.toHaveProperty("anthropic-workspace-id");
  });
});

describe("resolveProviderSettings", () => {
  it("プロバイダごとの baseURL・キー・ヘッダーを返す", () => {
    expect(resolveProviderSettings(config, "openai")).toEqual({
      baseURL:
        "https://gateway.ai.cloudflare.com/v1/account-1/gateway-1/openai",
      apiKey: "openai-key",
      headers: {
        "cf-aig-authorization": "Bearer gateway-token",
        "cf-aig-collect-log-payload": "false",
      },
    });
    expect(resolveProviderSettings(config, "anthropic").apiKey).toBe(
      "anthropic-key"
    );
  });

  it("そのプロバイダのキーがなければ、変数の名前を入れたエラーにする", () => {
    expect(() =>
      resolveProviderSettings({ ...config, openaiApiKey: undefined }, "openai")
    ).toThrow(/: OPENAI_API_KEY$/);
    expect(() =>
      resolveProviderSettings(
        { ...config, anthropicApiKey: undefined },
        "anthropic"
      )
    ).toThrow(/: ANTHROPIC_API_KEY$/);
  });
});
