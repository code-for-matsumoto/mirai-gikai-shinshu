import { describe, expect, it } from "vitest";
import { CHAT_CONVERSATION_ID_PATTERN } from "./chat-settings.ts";
import { createConversationId } from "./conversation-id.ts";

describe("createConversationId", () => {
  it("API が受け付ける形（UUID v4）にする", () => {
    for (let index = 0; index < 20; index++) {
      expect(createConversationId()).toMatch(CHAT_CONVERSATION_ID_PATTERN);
    }
    expect(createConversationId((bytes) => bytes.fill(0xff))).toBe(
      "ffffffff-ffff-4fff-bfff-ffffffffffff"
    );
    expect(createConversationId((bytes) => bytes.fill(0))).toBe(
      "00000000-0000-4000-8000-000000000000"
    );
  });

  it("毎回ちがう値になる", () => {
    expect(createConversationId()).not.toBe(createConversationId());
  });
});
