import { describe, expect, it } from "vitest";
import {
  buildChatSessionCookie,
  createChatSessionToken,
  hashChatSessionToken,
  readChatSessionToken,
} from "./chat-session.ts";

const TOKEN = "a".repeat(43);

describe("chat-session", () => {
  it("Cookie の見出しから、形の合う値だけを読む", () => {
    expect(readChatSessionToken(undefined)).toBeNull();
    expect(readChatSessionToken(`x=1; chat_session=${TOKEN}; y=2`)).toBe(TOKEN);
    expect(readChatSessionToken("chat_session=short")).toBeNull();
    expect(readChatSessionToken(`chat_session=${"a".repeat(42)}!`)).toBeNull();
    expect(readChatSessionToken(`other_chat_session=${TOKEN}`)).toBeNull();
  });

  it("新しい値は、43文字の base64url の乱数", () => {
    const token = createChatSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(readChatSessionToken(`chat_session=${token}`)).toBe(token);
    expect(createChatSessionToken()).not.toBe(token);
  });

  it("ハッシュは SHA-256 の16進（64文字）で、値そのものを含まない", async () => {
    const hash = await hashChatSessionToken(TOKEN);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(await hashChatSessionToken(TOKEN));
    expect(hash).not.toBe(await hashChatSessionToken("b".repeat(43)));
  });

  it("Cookie は HttpOnly・Secure・SameSite=Strict で、/api/chat にだけ送らせる", () => {
    expect(buildChatSessionCookie(TOKEN)).toBe(
      `chat_session=${TOKEN}; Path=/api/chat; Max-Age=86400; HttpOnly; Secure; SameSite=Strict`
    );
  });
});
