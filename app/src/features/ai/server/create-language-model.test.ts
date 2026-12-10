import { generateText } from "ai";
import { describe, expect, it } from "vitest";
import type { AiGatewayConfig } from "./ai-gateway-settings.ts";
import { createLanguageModel } from "./create-language-model.ts";

const config: AiGatewayConfig = {
  accountId: "account-1",
  gatewayId: "gateway-1",
  gatewayToken: "gateway-token",
  openaiApiKey: "openai-key",
  anthropicApiKey: "anthropic-key",
  anthropicWorkspaceId: "workspace-1",
};

type CapturedRequest = { url: string; headers: Headers };

/**
 * 外に出るリクエストを横取りして記録し、失敗させる。
 * SDK が実際にどこへ、どのヘッダーで送るかを確かめる。
 */
function captureRequest(): {
  fetch: typeof globalThis.fetch;
  requests: CapturedRequest[];
} {
  const requests: CapturedRequest[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    requests.push({ url, headers: new Headers(init?.headers) });
    return new Response(JSON.stringify({ error: { message: "stub" } }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  };
  return { fetch, requests };
}

async function sendOnce(
  modelId: Parameters<typeof createLanguageModel>[0]
): Promise<CapturedRequest> {
  const { fetch, requests } = captureRequest();
  await expect(
    generateText({
      model: createLanguageModel(modelId, config, { fetch }),
      prompt: "test",
      maxRetries: 0,
    })
  ).rejects.toThrow();
  expect(requests).toHaveLength(1);
  const [request] = requests;
  if (request === undefined) {
    throw new Error("リクエストが記録されていない");
  }
  return request;
}

describe("createLanguageModel", () => {
  it("OpenAI のモデルは、Gateway の openai 経路の Responses API に送る", async () => {
    const request = await sendOnce("gpt-5.4-mini");
    expect(request.url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account-1/gateway-1/openai/responses"
    );
    expect(request.headers.get("authorization")).toBe("Bearer openai-key");
    expect(request.headers.get("cf-aig-authorization")).toBe(
      "Bearer gateway-token"
    );
    expect(request.headers.get("cf-aig-collect-log-payload")).toBe("false");
    expect(request.headers.has("anthropic-workspace-id")).toBe(false);
  });

  it("Anthropic のモデルは、Gateway の anthropic 経路の Messages API に送る", async () => {
    const request = await sendOnce("claude-haiku-5-5");
    expect(request.url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account-1/gateway-1/anthropic/v1/messages"
    );
    expect(request.headers.get("x-api-key")).toBe("anthropic-key");
    expect(request.headers.get("cf-aig-authorization")).toBe(
      "Bearer gateway-token"
    );
    expect(request.headers.get("cf-aig-collect-log-payload")).toBe("false");
    expect(request.headers.get("anthropic-workspace-id")).toBe("workspace-1");
  });

  it("プロバイダのキーがなければ、モデルを作る時点でエラーにする", () => {
    expect(() =>
      createLanguageModel("gpt-5.4", { ...config, openaiApiKey: undefined })
    ).toThrow(/OPENAI_API_KEY/);
  });
});
