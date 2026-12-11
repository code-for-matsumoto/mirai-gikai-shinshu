import { describe, expect, it } from "vitest";
import {
  chatConversationListHref,
  chatConversationQuerySchema,
  countChatConversationPages,
  excerptChatText,
  formatChatConversationAuditLabel,
  isChatConversationId,
  japanDateStartUtc,
  toChatConversationFilter,
} from "./chat-admin-query.ts";

describe("chat-admin-query", () => {
  it("クエリを読み、読めない値は絞らないことにする", () => {
    expect(
      chatConversationQuerySchema.parse({
        bill: "12",
        from: "2026-12-01",
        to: "2026-12-11",
        page: "2",
      })
    ).toEqual({ bill: 12, from: "2026-12-01", to: "2026-12-11", page: 2 });
    expect(
      chatConversationQuerySchema.parse({
        bill: "x",
        from: "12/1",
        to: "2026-13-45",
        page: "-1",
      })
    ).toEqual({ bill: undefined, from: undefined, to: undefined, page: 1 });
  });

  it("日本時間の日付を、DB の時刻の範囲にする（to はその日の終わりまで）", () => {
    expect(japanDateStartUtc("2026-12-11")).toBe("2026-12-10T15:00:00Z");
    expect(
      toChatConversationFilter({
        bill: 3,
        from: "2026-12-01",
        to: "2026-12-11",
        page: 1,
      })
    ).toEqual({
      billId: 3,
      startedFrom: "2026-11-30T15:00:00Z",
      startedBefore: "2026-12-11T15:00:00Z",
    });
    expect(toChatConversationFilter({ page: 1 })).toEqual({
      billId: undefined,
      startedFrom: undefined,
      startedBefore: undefined,
    });
  });

  it("リンクの URL。既定の値はクエリに入れない", () => {
    expect(chatConversationListHref({})).toBe("/admin/chats");
    expect(
      chatConversationListHref({ bill: 3, from: "2026-12-01", page: 2 })
    ).toBe("/admin/chats?bill=3&from=2026-12-01&page=2");
    expect(countChatConversationPages(0)).toBe(1);
    expect(countChatConversationPages(51)).toBe(2);
  });

  it("会話の鍵は UUID v4 の形だけを受ける", () => {
    expect(isChatConversationId("0f8e2b9c-3d4a-4b5c-8d6e-7f8091a2b3c4")).toBe(
      true
    );
    expect(isChatConversationId("../x")).toBe(false);
    expect(isChatConversationId(undefined)).toBe(false);
  });

  it("質問の頭を出す", () => {
    expect(excerptChatText(" いつ\n から？ ")).toBe("いつ から？");
    expect(excerptChatText("あ".repeat(81))).toBe(`${"あ".repeat(80)}…`);
  });

  it("操作の記録の名前は、議案と始まった日時だけ", () => {
    expect(
      formatChatConversationAuditLabel(
        "知事提出 第1号 見本の条例案",
        "2026-12-11T03:04:05Z"
      )
    ).toBe(
      "知事提出 第1号 見本の条例案 の AI チャットの会話（2026-12-11 12:04 に始まったもの）"
    );
    expect(formatChatConversationAuditLabel(null, "2026-12-11T03:04:05Z")).toBe(
      "（消えた議案） の AI チャットの会話（2026-12-11 12:04 に始まったもの）"
    );
  });
});
