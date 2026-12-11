import { APICallError, NoObjectGeneratedError } from "ai";
import { describe, expect, it } from "vitest";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import {
  createExplanationDraftGenerator,
  describeGenerationError,
} from "./explanation-draft-generator.ts";

// LLM は呼ばない。外に出るリクエストを fetch の差し替えで受け、決まった応答を返す。

const CONFIG: AiGatewayConfig = {
  accountId: "account",
  gatewayId: "gateway",
  gatewayToken: "gateway-token",
  anthropicApiKey: "anthropic-key",
};

const OUTPUT = {
  standard: {
    headline: "見出し",
    summary: "要約。",
    body: "本文。",
    claims: [{ statement: "本文", sourceNumbers: [1], excerpt: "本文" }],
    gaps: [],
  },
  detailed: {
    headline: "見出し",
    summary: "要約。",
    body: "本文。",
    claims: [],
    gaps: ["確かめられなかったこと"],
  },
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
        input_tokens: 1200,
        output_tokens: 300,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("createExplanationDraftGenerator", () => {
  it("Gateway の Anthropic の経路に、指示と決まった形を付けて送り、結果と使った量を返す", async () => {
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    const generator = createExplanationDraftGenerator(CONFIG, {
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
      usage: expect.objectContaining({ inputTokens: 1200, outputTokens: 300 }),
    });
    expect(generator.modelId).toBe("claude-sonnet-5-5");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account/gateway/anthropic/v1/messages"
    );
    expect(requests[0].body.model).toBe("claude-sonnet-5-5");
    expect(JSON.stringify(requests[0].body.system)).toContain("指示");
    // 構造化出力（決まった形）を求めている。
    expect(JSON.stringify(requests[0].body)).toContain("sourceNumbers");
  });

  it("共有の部分（会期の資料）があれば、その終わりにプロンプトキャッシュの区切りを付けて先に送る", async () => {
    const bodies: Record<string, unknown>[] = [];
    const generator = createExplanationDraftGenerator(CONFIG, {
      fetch: async (_input, init) => {
        bodies.push(JSON.parse(String(init?.body)));
        return anthropicResponse(JSON.stringify(OUTPUT));
      },
    });
    const result = await generator.generate({
      instructions: "指示",
      sharedPrompt: "会期の資料",
      prompt: "議案の情報",
    });
    expect(result.ok).toBe(true);
    const messages = bodies[0].messages as {
      role: string;
      content: { type: string; text: string; cache_control?: unknown }[];
    }[];
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe("user");
    expect(messages[0].content.map((part) => part.text)).toEqual([
      "会期の資料",
      "議案の情報",
    ]);
    expect(messages[0].content[0].cache_control).toEqual({
      type: "ephemeral",
    });
    expect(messages[0].content[1].cache_control).toBeUndefined();
  });

  it("共有の部分がなければ、キャッシュの区切りを付けない（1議案ずつのとき）", async () => {
    const bodies: string[] = [];
    const generator = createExplanationDraftGenerator(CONFIG, {
      fetch: async (_input, init) => {
        bodies.push(String(init?.body));
        return anthropicResponse(JSON.stringify(OUTPUT));
      },
    });
    await generator.generate({ instructions: "指示", prompt: "本文" });
    expect(bodies[0]).not.toContain("cache_control");
  });

  it("やり直しを0回にすると、失敗しても1回しか送らない", async () => {
    let calls = 0;
    const generator = createExplanationDraftGenerator(CONFIG, {
      maxRetries: 0,
      fetch: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            type: "error",
            error: { type: "overloaded_error", message: "混んでいる" },
          }),
          { status: 529, headers: { "content-type": "application/json" } }
        );
      },
    });
    const result = await generator.generate({
      instructions: "指示",
      prompt: "本文",
    });
    expect(result.ok).toBe(false);
    expect(calls).toBe(1);
  });

  it("形に合わない応答は、本文を入れない失敗の文にする", async () => {
    const generator = createExplanationDraftGenerator(CONFIG, {
      fetch: async () => anthropicResponse("ただの文です"),
    });
    const result = await generator.generate({
      instructions: "指示",
      prompt: "本文",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("出力が決まった形になっていなかった");
    expect(result.reason).not.toContain("ただの文");
  });

  it("プロバイダのエラーは、種類と HTTP の状態だけにする", async () => {
    const generator = createExplanationDraftGenerator(CONFIG, {
      fetch: async () =>
        new Response(
          JSON.stringify({
            type: "error",
            error: { type: "invalid_request_error", message: "秘密の本文" },
          }),
          { status: 400, headers: { "content-type": "application/json" } }
        ),
    });
    const result = await generator.generate({
      instructions: "指示",
      prompt: "本文",
    });
    expect(result).toEqual({
      ok: false,
      reason: "LLM の呼び出しに失敗した（AI_APICallError、HTTP 400）",
      usage: null,
    });
  });
});

describe("describeGenerationError", () => {
  it("エラーの文言を入れない", () => {
    expect(describeGenerationError(new Error("本文を含む文言"))).toBe(
      "LLM の呼び出しに失敗した（Error）"
    );
    expect(
      describeGenerationError(
        new NoObjectGeneratedError({
          message: "本文",
          text: "本文",
          response: {
            id: "x",
            timestamp: new Date(),
            modelId: "m",
          },
          usage: {
            inputTokens: 1,
            outputTokens: 1,
            totalTokens: 2,
            inputTokenDetails: {
              noCacheTokens: 1,
              cacheReadTokens: 0,
              cacheWriteTokens: 0,
            },
            outputTokenDetails: { textTokens: 1, reasoningTokens: 0 },
          },
          finishReason: "length",
        })
      )
    ).toBe("出力が長さの上限で途中で切れた");
    expect(
      describeGenerationError(
        new APICallError({
          message: "本文",
          url: "https://example.com",
          requestBodyValues: {},
          statusCode: 429,
        })
      )
    ).toBe("LLM の呼び出しに失敗した（AI_APICallError、HTTP 429）");
  });
});
