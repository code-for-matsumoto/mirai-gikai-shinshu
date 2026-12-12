import { simulateReadableStream } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AiGatewayConfig } from "#src/features/ai/server/ai-gateway-settings.ts";
import { CHAT_MODEL } from "../shared/types/chat-values.ts";
import {
  CHAT_PREAMBLE_HOLD_CHARS,
  type ChatAnswerEvent,
  createChatAnswerer,
} from "./chat-answerer.ts";

/*
 * 答え手を、外に出るリクエストを差し替えて確かめる（LLM は呼ばない）。
 * Anthropic の Messages API のストリーミングの形（SSE）を、fetch の代わりに返す。
 */

const CONFIG: AiGatewayConfig = {
  accountId: "account",
  gatewayId: "gateway",
  gatewayToken: "gateway-token",
  anthropicApiKey: "anthropic-key",
};

const PROMPT = {
  instructions: "指示の目印",
  messages: [{ role: "user" as const, content: "質問の目印" }],
};

function sse(events: SseEvent[]): string {
  return events
    .map(
      ({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    )
    .join("");
}

type SseEvent = { event: string; data: unknown };

/** ウェブ検索を1回使い、結果を受け取った、の2つの区画（index は start と start + 1）。 */
function webSearchBlocks(start: number): SseEvent[] {
  return [
    {
      event: "content_block_start",
      data: {
        type: "content_block_start",
        index: start,
        content_block: {
          type: "server_tool_use",
          id: "srvtoolu_1",
          name: "web_search",
          input: {},
        },
      },
    },
    {
      event: "content_block_delta",
      data: {
        type: "content_block_delta",
        index: start,
        delta: {
          type: "input_json_delta",
          partial_json: '{"query":"検索の語の目印"}',
        },
      },
    },
    {
      event: "content_block_stop",
      data: { type: "content_block_stop", index: start },
    },
    {
      event: "content_block_start",
      data: {
        type: "content_block_start",
        index: start + 1,
        content_block: {
          type: "web_search_tool_result",
          tool_use_id: "srvtoolu_1",
          content: [
            {
              type: "web_search_result",
              url: "https://example.com/result",
              title: "検索の結果の目印",
              encrypted_content: "encrypted",
              page_age: null,
            },
          ],
        },
      },
    },
    {
      event: "content_block_stop",
      data: { type: "content_block_stop", index: start + 1 },
    },
  ];
}

/** 文の区画1つ。 */
function textBlock(index: number, texts: string[]): SseEvent[] {
  return [
    {
      event: "content_block_start",
      data: {
        type: "content_block_start",
        index,
        content_block: { type: "text", text: "" },
      },
    },
    ...texts.map((text) => ({
      event: "content_block_delta",
      data: {
        type: "content_block_delta",
        index,
        delta: { type: "text_delta", text },
      },
    })),
    {
      event: "content_block_stop",
      data: { type: "content_block_stop", index },
    },
  ];
}

function anthropicStream(
  texts: string[],
  stopReason: string,
  before: SseEvent[] = [],
  index = 0
): string {
  return sse([
    {
      event: "message_start",
      data: {
        type: "message_start",
        message: {
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-haiku-5-5",
          content: [],
          stop_reason: null,
          usage: { input_tokens: 1200, output_tokens: 1 },
        },
      },
    },
    ...before,
    {
      event: "content_block_start",
      data: {
        type: "content_block_start",
        index,
        content_block: { type: "text", text: "" },
      },
    },
    ...texts.map((text) => ({
      event: "content_block_delta",
      data: {
        type: "content_block_delta",
        index,
        delta: { type: "text_delta", text },
      },
    })),
    {
      event: "content_block_stop",
      data: { type: "content_block_stop", index },
    },
    {
      event: "message_delta",
      data: {
        type: "message_delta",
        delta: { stop_reason: stopReason },
        usage: { output_tokens: 80 },
      },
    },
    { event: "message_stop", data: { type: "message_stop" } },
  ]);
}

function fetchReturning(response: () => Response) {
  const calls: { url: string; body: string; headers: Headers }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      body: String(init?.body ?? ""),
      headers: new Headers(init?.headers),
    });
    return response();
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls };
}

async function collect(
  iterable: AsyncIterable<ChatAnswerEvent>
): Promise<ChatAnswerEvent[]> {
  const events: ChatAnswerEvent[] = [];
  for await (const event of iterable) {
    events.push(event);
  }
  return events;
}

function streamResponse(body: string): Response {
  return new Response(
    simulateReadableStream({
      chunks: [body],
      chunkDelayInMs: null,
    }).pipeThrough(new TextEncoderStream()),
    { status: 200, headers: { "Content-Type": "text/event-stream" } }
  );
}

describe("createChatAnswerer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("AI Gateway の Anthropic の経路に送り、答えの続きと使った量を返す", async () => {
    const { fetch, calls } = fetchReturning(() =>
      streamResponse(anthropicStream(["答えの", "目印"], "end_turn"))
    );
    const answerer = createChatAnswerer(CONFIG, { fetch });
    const events = await collect(
      answerer.answer(PROMPT, new AbortController().signal)
    );
    // 短い答えは、検索の前置きでないと分かるまでためてから、まとめて返す。
    expect(events.filter((event) => event.type === "text")).toEqual([
      { type: "text", text: "答えの目印" },
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "finish",
      truncated: false,
      usage: { inputTokens: 1200, outputTokens: 80 },
      webSearches: 0,
    });
    expect(events.some((event) => event.type === "searching")).toBe(false);
    expect(calls[0]?.url).toBe(
      "https://gateway.ai.cloudflare.com/v1/account/gateway/anthropic/v1/messages"
    );
    // Gateway のログに本文を残さない。
    expect(calls[0]?.headers.get("cf-aig-collect-log-payload")).toBe("false");
    const body = JSON.parse(calls[0]?.body ?? "{}");
    expect(body.model).toBe(CHAT_MODEL);
    expect(body.max_tokens).toBe(800);
    expect(body.stream).toBe(true);
    // ウェブ検索を、回数の上限つきで使えるようにしてある。
    expect(body.tools).toEqual([
      expect.objectContaining({
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 3,
      }),
    ]);
  });

  it("ウェブ検索を使うと、searching を知らせ、使った回数を返す", async () => {
    const { fetch } = fetchReturning(() =>
      streamResponse(
        anthropicStream(
          ["調べた答えの目印"],
          "end_turn",
          [
            ...textBlock(0, [
              "This question needs a search, ",
              "so I'll search.",
            ]),
            ...webSearchBlocks(1),
          ],
          3
        )
      )
    );
    const events = await collect(
      createChatAnswerer(CONFIG, { fetch }).answer(
        PROMPT,
        new AbortController().signal
      )
    );
    expect(events.filter((event) => event.type === "searching")).toHaveLength(
      1
    );
    expect(events.filter((event) => event.type === "text")).toEqual([
      { type: "text", text: "調べた答えの目印" },
    ]);
    expect(events.at(-1)).toMatchObject({ type: "finish", webSearches: 1 });
    // 検索の前に書いた前置きは捨てる。
    expect(JSON.stringify(events)).not.toContain("I'll search");
    // 検索の結果のページの URL は、リンクにしてよいサイトとして返す。
    expect(events).toContainEqual({
      type: "links",
      urls: ["https://example.com/result"],
    });
    // 検索の語や、結果の題名は、出来事に入れない。
    expect(JSON.stringify(events)).not.toContain("検索の語の目印");
    expect(JSON.stringify(events)).not.toContain("検索の結果の目印");
  });

  it("ためておく長さを超えた答えは、そこから届いたまま流す", async () => {
    const head = "あ".repeat(CHAT_PREAMBLE_HOLD_CHARS + 1);
    const { fetch } = fetchReturning(() =>
      streamResponse(anthropicStream([head, "続き1", "続き2"], "end_turn"))
    );
    const events = await collect(
      createChatAnswerer(CONFIG, { fetch }).answer(
        PROMPT,
        new AbortController().signal
      )
    );
    expect(events.filter((event) => event.type === "text")).toEqual([
      { type: "text", text: head },
      { type: "text", text: "続き1" },
      { type: "text", text: "続き2" },
    ]);
  });

  it("長さの上限で止まったら truncated", async () => {
    const { fetch } = fetchReturning(() =>
      streamResponse(anthropicStream(["途中"], "max_tokens"))
    );
    const events = await collect(
      createChatAnswerer(CONFIG, { fetch }).answer(
        PROMPT,
        new AbortController().signal
      )
    );
    expect(events.at(-1)).toMatchObject({ type: "finish", truncated: true });
  });

  it("失敗したら、エラーの種類だけを返し、console に何も出さない（本文が入るため）", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { fetch } = fetchReturning(
      () =>
        new Response(
          JSON.stringify({
            type: "error",
            error: { type: "overloaded_error", message: "質問の目印" },
          }),
          { status: 529, headers: { "Content-Type": "application/json" } }
        )
    );
    const events = await collect(
      createChatAnswerer(CONFIG, { fetch }).answer(
        PROMPT,
        new AbortController().signal
      )
    );
    const last = events.at(-1);
    expect(last?.type).toBe("error");
    expect(JSON.stringify(last)).not.toContain("目印");
    expect(JSON.stringify(last)).toContain("529");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("中止されたら aborted で終える", async () => {
    const controller = new AbortController();
    controller.abort();
    const { fetch } = fetchReturning(() =>
      streamResponse(anthropicStream(["答え"], "end_turn"))
    );
    const events = await collect(
      createChatAnswerer(CONFIG, { fetch }).answer(PROMPT, controller.signal)
    );
    expect(events.at(-1)).toEqual({ type: "aborted" });
  });
});
