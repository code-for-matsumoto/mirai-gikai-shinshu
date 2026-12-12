import { describe, expect, it } from "vitest";
import {
  type ChatStreamEvent,
  encodeChatStreamEvent,
  parseChatStreamLine,
  readChatFailureReason,
  splitChatStreamChunk,
} from "./chat-stream.ts";

describe("chat-stream", () => {
  it("出来事を1行の JSON にし、読み戻せる", () => {
    const events: ChatStreamEvent[] = [
      {
        type: "sources",
        sources: [{ number: 1, label: "県議会のページ", href: "https://x" }],
      },
      { type: "searching" },
      { type: "links", urls: ["https://www.pref.nagano.lg.jp/"] },
      { type: "text", text: "改行\nを含む答え" },
      { type: "done", truncated: true },
      { type: "error" },
    ];
    const text = events.map(encodeChatStreamEvent).join("");
    expect(text.split("\n")).toHaveLength(events.length + 1);
    expect(splitChatStreamChunk("", text)).toEqual({ events, rest: "" });
  });

  it("行の途中で切れた残りを、次の塊につなげる", () => {
    const line = encodeChatStreamEvent({ type: "text", text: "答え" });
    const first = splitChatStreamChunk("", line.slice(0, 5));
    expect(first).toEqual({ events: [], rest: line.slice(0, 5) });
    const second = splitChatStreamChunk(first.rest, line.slice(5));
    expect(second).toEqual({
      events: [{ type: "text", text: "答え" }],
      rest: "",
    });
  });

  it("知らない形の行は読み飛ばす", () => {
    expect(parseChatStreamLine("{")).toBeNull();
    expect(parseChatStreamLine("1")).toBeNull();
    expect(parseChatStreamLine('{"type":"html","html":"<b>"}')).toBeNull();
    expect(parseChatStreamLine('{"type":"text","text":1}')).toBeNull();
    expect(
      parseChatStreamLine('{"type":"sources","sources":[{"number":"1"}]}')
    ).toBeNull();
  });

  it("断ったときの理由を読む。知らないものは error", () => {
    expect(readChatFailureReason({ ok: false, reason: "site_busy" })).toBe(
      "site_busy"
    );
    expect(readChatFailureReason({ reason: "<script>" })).toBe("error");
    expect(readChatFailureReason(null)).toBe("error");
  });
});
