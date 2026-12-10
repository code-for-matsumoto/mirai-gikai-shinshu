import { describe, expect, it } from "vitest";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  AI_EVAL_JUDGE_MODEL,
  createExplanationDraftJudge,
} from "./explanation-draft-judge.ts";

// LLM は呼ばない。外に出るリクエストを fetch の差し替えで受け、決まった応答を返す。

const CONFIG: AiGatewayConfig = {
  accountId: "account",
  gatewayId: "gateway",
  gatewayToken: "gateway-token",
  anthropicApiKey: "anthropic-key",
};

const SCORES = {
  unsupportedStatements: 0,
  numberErrors: 0,
  nonNeutralExpressions: 0,
  neutrality: 5,
  readability: 4,
};
const OUTPUT = { standard: SCORES, detailed: SCORES };

function anthropicResponse(text: string): Response {
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: AI_EVAL_JUDGE_MODEL,
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: {
        input_tokens: 5000,
        output_tokens: 200,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("createExplanationDraftJudge", () => {
  it("Gateway の経路に、採点の基準と決まった形を付けて送り、点と使った量を返す", async () => {
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    const judge = createExplanationDraftJudge(CONFIG, undefined, {
      fetch: async (input, init) => {
        requests.push({
          url: String(input),
          body: JSON.parse(String(init?.body)),
        });
        return anthropicResponse(JSON.stringify(OUTPUT));
      },
    });
    const result = await judge.judge({ instructions: "基準", prompt: "本文" });
    expect(result).toEqual({
      ok: true,
      output: OUTPUT,
      usage: expect.objectContaining({ inputTokens: 5000, outputTokens: 200 }),
    });
    expect(judge.modelId).toBe("claude-sonnet-5-5");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account/gateway/anthropic/v1/messages"
    );
    expect(JSON.stringify(requests[0].body.system)).toContain("基準");
    expect(JSON.stringify(requests[0].body)).toContain("unsupportedStatements");
  });

  it("採点のモデルを選べる", () => {
    expect(createExplanationDraftJudge(CONFIG, "claude-opus-5-5").modelId).toBe(
      "claude-opus-5-5"
    );
  });

  it("プロバイダのエラーは、種類と HTTP の状態だけにする", async () => {
    const judge = createExplanationDraftJudge(CONFIG, undefined, {
      fetch: async () =>
        new Response(
          JSON.stringify({
            type: "error",
            error: { type: "invalid_request_error", message: "秘密の本文" },
          }),
          { status: 400, headers: { "content-type": "application/json" } }
        ),
    });
    const result = await judge.judge({ instructions: "基準", prompt: "本文" });
    expect(result).toEqual({
      ok: false,
      reason: "LLM の呼び出しに失敗した（AI_APICallError、HTTP 400）",
      usage: null,
    });
  });
});
