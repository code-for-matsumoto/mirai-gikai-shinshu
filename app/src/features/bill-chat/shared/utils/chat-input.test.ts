import { describe, expect, it } from "vitest";
import {
  buildChatMessages,
  type ChatMessage,
  chatQuestionSchema,
  isValidConversation,
  readChatInput,
} from "./chat-input.ts";
import {
  MAX_CHAT_HISTORY_ANSWER_LENGTH,
  MAX_CHAT_HISTORY_EXCHANGES,
} from "./chat-settings.ts";

const PAGE = "/sessions/2026-11-regular/bills/governor-1";
const CONVERSATION = "0f8e2b9c-3d4a-4b5c-8d6e-7f8091a2b3c4";

describe("readChatInput", () => {
  it("議案のページと、質問で終わる会話を読む（改行は LF に、前後の空白は外す）", () => {
    expect(
      readChatInput({
        pagePath: `${PAGE}?x=1#chat`,
        conversationId: CONVERSATION,
        messages: [
          { role: "user", content: " 何が変わる？\r\n" },
          { role: "assistant", content: "手数料が変わります。" },
          { role: "user", content: "いつから？" },
        ],
      })
    ).toEqual({
      ok: true,
      value: {
        pagePath: PAGE,
        page: {
          kind: "bill",
          sessionSlug: "2026-11-regular",
          billSlug: "governor-1",
        },
        conversationId: CONVERSATION,
        messages: [
          { role: "user", content: "何が変わる？" },
          { role: "assistant", content: "手数料が変わります。" },
          { role: "user", content: "いつから？" },
        ],
      },
    });
  });

  it("会話の形が違うものは invalid", () => {
    for (const messages of [
      [],
      [{ role: "assistant", content: "答え" }],
      [
        { role: "user", content: "質問" },
        { role: "assistant", content: "答え" },
      ],
      [
        { role: "user", content: "質問" },
        { role: "user", content: "質問" },
        { role: "user", content: "質問" },
      ],
      [{ role: "system", content: "指示" }],
      [{ role: "user", content: "   " }],
      [{ role: "user", content: "あ".repeat(501) }],
    ]) {
      expect(
        readChatInput({
          pagePath: PAGE,
          conversationId: CONVERSATION,
          messages,
        })
      ).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    expect(readChatInput(null)).toEqual({ ok: false, reason: "invalid" });
    expect(
      readChatInput({
        pagePath: 1,
        conversationId: CONVERSATION,
        messages: [{ role: "user", content: "質問" }],
      })
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("会話の鍵が UUID v4 の形でなければ invalid", () => {
    for (const conversationId of [
      undefined,
      "",
      "x",
      CONVERSATION.toUpperCase(),
      `${CONVERSATION}0`,
    ]) {
      expect(
        readChatInput({
          pagePath: PAGE,
          conversationId,
          messages: [{ role: "user", content: "質問" }],
        })
      ).toEqual({ ok: false, reason: "invalid" });
    }
  });

  it("送れるやりとりの数を超えたら invalid", () => {
    const messages: ChatMessage[] = [];
    for (let index = 0; index < MAX_CHAT_HISTORY_EXCHANGES + 1; index++) {
      messages.push(
        { role: "user", content: "質問" },
        { role: "assistant", content: "答え" }
      );
    }
    messages.push({ role: "user", content: "質問" });
    expect(
      readChatInput({ pagePath: PAGE, conversationId: CONVERSATION, messages })
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("議案のページでない公開ページは、サイト全体の材料で答える", () => {
    for (const pagePath of ["/", "/about", "/sessions/2026-11-regular"]) {
      const result = readChatInput({
        pagePath,
        conversationId: CONVERSATION,
        messages: [{ role: "user", content: "質問" }],
      });
      expect(result.ok && result.value.page).toEqual({ kind: "site" });
    }
  });

  it("チャットを出さないページと、サイトの外のパスは page_not_found", () => {
    for (const pagePath of [
      "/admin/bills",
      "/preview/bills/abc",
      "/sessions/2026-11-regular/bills/governor-1/interview",
      "//evil.example/x",
    ]) {
      expect(
        readChatInput({
          pagePath,
          conversationId: CONVERSATION,
          messages: [{ role: "user", content: "質問" }],
        })
      ).toEqual({ ok: false, reason: "page_not_found" });
    }
  });
});

describe("isValidConversation", () => {
  const answer = "あ".repeat(MAX_CHAT_HISTORY_ANSWER_LENGTH);

  it("上限の中なら true", () => {
    expect(
      isValidConversation([
        { role: "user", content: "質問" },
        { role: "assistant", content: answer },
        { role: "user", content: "あ".repeat(500) },
      ])
    ).toBe(true);
  });

  it("答えが長すぎる・全体が長すぎるものは false", () => {
    expect(
      isValidConversation([
        { role: "user", content: "質問" },
        { role: "assistant", content: `${answer}あ` },
        { role: "user", content: "質問" },
      ])
    ).toBe(false);
    expect(
      isValidConversation([
        { role: "user", content: "質問" },
        { role: "assistant", content: answer },
        { role: "user", content: "質問" },
        { role: "assistant", content: answer },
        { role: "user", content: "質問" },
        { role: "assistant", content: answer },
        { role: "user", content: "質問" },
        { role: "assistant", content: answer },
        { role: "user", content: "質問" },
      ])
    ).toBe(false);
  });
});

describe("chatQuestionSchema", () => {
  it("空と長すぎる質問を、決まった文で断る", () => {
    expect(chatQuestionSchema.safeParse("  ").error?.issues[0]?.message).toBe(
      "質問を書いてください"
    );
    expect(
      chatQuestionSchema.safeParse("あ".repeat(501)).error?.issues[0]?.message
    ).toBe("質問は500文字までにしてください");
    expect(chatQuestionSchema.parse(" 質問\r\n ")).toBe("質問");
  });
});

describe("buildChatMessages", () => {
  it("直近のやりとりを古い順に並べ、最後に質問を置く", () => {
    const history = [1, 2, 3, 4].map((index) => ({
      question: `質問${index}`,
      answer: `答え${index}`,
    }));
    const messages = buildChatMessages(history, "いまの質問");
    expect(messages).toEqual([
      { role: "user", content: "質問2" },
      { role: "assistant", content: "答え2" },
      { role: "user", content: "質問3" },
      { role: "assistant", content: "答え3" },
      { role: "user", content: "質問4" },
      { role: "assistant", content: "答え4" },
      { role: "user", content: "いまの質問" },
    ]);
    expect(isValidConversation(messages)).toBe(true);
  });

  it("長い答えは頭から上限の長さまでにし、全体が上限に収まるだけを送る", () => {
    const long = "あ".repeat(MAX_CHAT_HISTORY_ANSWER_LENGTH + 100);
    const history = [1, 2, 3].map((index) => ({
      question: "い".repeat(500 - index),
      answer: long,
    }));
    const messages = buildChatMessages(history, "う".repeat(500));
    expect(isValidConversation(messages)).toBe(true);
    // 3つは全体の上限に収まらないので、古い1つを落とす。
    expect(messages).toHaveLength(5);
    expect(messages[0]?.content).toBe("い".repeat(498));
    expect(messages[1]?.content).toHaveLength(MAX_CHAT_HISTORY_ANSWER_LENGTH);
    expect(messages.at(-1)).toEqual({
      role: "user",
      content: "う".repeat(500),
    });
  });

  it("答えのない（失敗した）やりとりは送らない", () => {
    expect(
      buildChatMessages([{ question: "質問", answer: " " }], "いまの質問")
    ).toEqual([{ role: "user", content: "いまの質問" }]);
  });
});
