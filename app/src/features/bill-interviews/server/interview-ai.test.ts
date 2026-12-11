import { describe, expect, it } from "vitest";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { createInterviewAi } from "./interview-ai.ts";
import {
  buildInterviewSessionCookie,
  readInterviewSessionToken,
} from "./interview-session.ts";

/*
 * AI インタビューの LLM の呼び出しを、外に出るリクエストを差し替えて確かめる（LLM は呼ばない）。
 */

const CONFIG: AiGatewayConfig = {
  accountId: "account",
  gatewayId: "gateway",
  gatewayToken: "gateway-token",
  anthropicApiKey: "anthropic-key",
};

const PROMPT = {
  instructions: "指示の目印",
  messages: [{ role: "user" as const, content: "答えの目印" }],
};

function anthropicResponse(model: string, text: string): Response {
  return new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model,
      content: [{ type: "text", text }],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 900, output_tokens: 40 },
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

describe("createInterviewAi", () => {
  it("質問は Haiku、柱の案は Sonnet で、Gateway の Anthropic の経路に送り、本文はログに残させない", async () => {
    const requests: { url: string; body: string; headers: Headers }[] = [];
    const ai = createInterviewAi(CONFIG, {
      fetch: async (input, init) => {
        requests.push({
          url: String(input),
          body: String(init?.body),
          headers: new Headers(init?.headers),
        });
        const model = JSON.parse(String(init?.body)).model as string;
        return anthropicResponse(
          model,
          model === "claude-sonnet-5-5"
            ? JSON.stringify({ pillars: ["案1", "案2", "案3"] })
            : JSON.stringify({ done: false, question: "どう思いますか？" })
        );
      },
    });
    expect(await ai.nextQuestion(PROMPT)).toEqual({
      ok: true,
      output: { done: false, question: "どう思いますか？" },
      usage: expect.objectContaining({ inputTokens: 900, outputTokens: 40 }),
    });
    expect(await ai.suggestPillars(PROMPT)).toMatchObject({
      ok: true,
      output: { pillars: ["案1", "案2", "案3"] },
    });
    expect(requests.map((r) => JSON.parse(r.body).model)).toEqual([
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
    ]);
    expect(requests[0].url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account/gateway/anthropic/v1/messages"
    );
    expect(requests[0].headers.get("cf-aig-collect-log-payload")).toBe("false");
    expect(requests[0].body).toContain("指示の目印");
    expect(requests[0].body).toContain("答えの目印");
  });

  it("失敗は、決まった種類だけを返す（プロバイダの文言を返さない）", async () => {
    const ai = createInterviewAi(CONFIG, {
      fetch: async () =>
        new Response(
          JSON.stringify({
            type: "error",
            error: { type: "invalid_request_error", message: "答えの目印" },
          }),
          { status: 400, headers: { "content-type": "application/json" } }
        ),
    });
    const result = await ai.summarize(PROMPT);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain("目印");
  });

  it("形の違う答えは NoObjectGeneratedError の種類にし、使った量を返す", async () => {
    const ai = createInterviewAi(CONFIG, {
      fetch: async () => anthropicResponse("claude-haiku-5-5", "目印の文"),
    });
    const result = await ai.moderate(PROMPT);
    expect(result).toMatchObject({
      ok: false,
      kind: "NoObjectGeneratedError",
    });
    expect(JSON.stringify(result)).not.toContain("目印");
  });
});

describe("interview-session", () => {
  const TOKEN = "A".repeat(43);

  it("Cookie からインタビューのセッションの値を読む。形が違えば null", () => {
    expect(
      readInterviewSessionToken(`chat_session=x; interview_session=${TOKEN}`)
    ).toBe(TOKEN);
    expect(readInterviewSessionToken("interview_session=short")).toBeNull();
    expect(readInterviewSessionToken(undefined)).toBeNull();
  });

  it("Cookie は HttpOnly・Secure・SameSite=Strict で、/api/interview に絞る", () => {
    expect(buildInterviewSessionCookie(TOKEN)).toBe(
      `interview_session=${TOKEN}; Path=/api/interview; Max-Age=86400; HttpOnly; Secure; SameSite=Strict`
    );
  });
});
