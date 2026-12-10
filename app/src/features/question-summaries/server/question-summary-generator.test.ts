import { describe, expect, it } from "vitest";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { createQuestionSummaryGenerator } from "./question-summary-generator.ts";

// LLM は呼ばない。外に出るリクエストを fetch の差し替えで受け、決まった応答を返す。

const CONFIG: AiGatewayConfig = {
  accountId: "account",
  gatewayId: "gateway",
  gatewayToken: "gateway-token",
  anthropicApiKey: "anthropic-key",
};

const OUTPUT = {
  items: [
    {
      heading: "見出し",
      noticeTopicNumber: 1,
      question: "尋ねた。",
      answers: [{ responder: "知事", answer: "答えた。" }],
      excerpts: ["抜き出し"],
    },
  ],
  gaps: [],
};

function anthropicResponse(text: string): Response {
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-sonnet-5-5",
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: {
        input_tokens: 900,
        output_tokens: 200,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("createQuestionSummaryGenerator", () => {
  it("Gateway の Anthropic の経路に、指示と決まった形を付けて送り、結果と使った量を返す", async () => {
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    const generator = createQuestionSummaryGenerator(CONFIG, {
      fetch: async (input, init) => {
        requests.push({
          url: String(input),
          body: JSON.parse(String(init?.body)),
        });
        return anthropicResponse(JSON.stringify(OUTPUT));
      },
    });
    const result = await generator.generate({
      instructions: "指示",
      prompt: "本文",
    });
    expect(result).toEqual({
      ok: true,
      output: OUTPUT,
      usage: expect.objectContaining({ inputTokens: 900, outputTokens: 200 }),
    });
    expect(generator.modelId).toBe("claude-sonnet-5-5");
    expect(requests[0].url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account/gateway/anthropic/v1/messages"
    );
    expect(JSON.stringify(requests[0].body.system)).toContain("指示");
    expect(JSON.stringify(requests[0].body)).toContain("noticeTopicNumber");
  });

  it("形に合わない応答は、本文を入れない失敗の文にする", async () => {
    const generator = createQuestionSummaryGenerator(CONFIG, {
      fetch: async () => anthropicResponse("ただの文です"),
    });
    const result = await generator.generate({
      instructions: "指示",
      prompt: "本文",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).not.toContain("ただの文");
  });
});
