import { z } from "zod";
import { CHAT_CONVERSATION_ID_PATTERN } from "./chat-settings.ts";

/*
 * 管理画面の AI チャットの会話の一覧（/admin/chats）の、絞り込みとページ。
 * 議案（?bill=12）と、会話の始まった日（日本時間。?from=2026-12-01&to=2026-12-11）で絞る。
 */

/** 一覧の1ページの件数。 */
export const CHAT_CONVERSATIONS_PER_PAGE = 50;

/** 一覧に出す、最初の質問の頭の長さ（文字）。 */
const EXCERPT_LENGTH = 80;

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));

/**
 * 一覧の画面のクエリ。読めない値は、絞らないことにする
 * （URL を手で直されても、画面がエラーにならないように）。
 */
export const chatConversationQuerySchema = z.object({
  bill: z.coerce.number().int().positive().optional().catch(undefined),
  from: dateSchema.optional().catch(undefined),
  to: dateSchema.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type ChatConversationQuery = z.infer<typeof chatConversationQuerySchema>;

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 日本時間のその日の0時を、DB の時刻の形（UTC、秒まで）にする。 */
export function japanDateStartUtc(date: string, addDays = 0): string {
  const time =
    Date.parse(`${date}T00:00:00Z`) - JST_OFFSET_MS + addDays * DAY_MS;
  return new Date(time).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** クエリを、repository の絞り込みにする。to はその日の終わりまで含める。 */
export function toChatConversationFilter(query: ChatConversationQuery): {
  billId?: number;
  startedFrom?: string;
  startedBefore?: string;
} {
  return {
    billId: query.bill,
    startedFrom:
      query.from === undefined ? undefined : japanDateStartUtc(query.from),
    startedBefore:
      query.to === undefined ? undefined : japanDateStartUtc(query.to, 1),
  };
}

/** 件数から、ページの数（会話がなくても1）。 */
export function countChatConversationPages(total: number): number {
  return Math.max(1, Math.ceil(total / CHAT_CONVERSATIONS_PER_PAGE));
}

/** 絞り込みとページを、リンクの URL にする。既定の値はクエリに入れない。 */
export function chatConversationListHref(
  query: Partial<ChatConversationQuery>
): string {
  const params = new URLSearchParams();
  if (query.bill !== undefined) {
    params.set("bill", String(query.bill));
  }
  if (query.from !== undefined) {
    params.set("from", query.from);
  }
  if (query.to !== undefined) {
    params.set("to", query.to);
  }
  if (query.page !== undefined && query.page > 1) {
    params.set("page", String(query.page));
  }
  const search = params.toString();
  return search ? `/admin/chats?${search}` : "/admin/chats";
}

/** 会話の画面の URL の鍵として読めるか。 */
export function isChatConversationId(value: unknown): value is string {
  return typeof value === "string" && CHAT_CONVERSATION_ID_PATTERN.test(value);
}

/** 一覧に出す、質問の頭（空白をまとめ、長ければ「…」）。 */
export function excerptChatText(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  return chars.length > EXCERPT_LENGTH
    ? `${chars.slice(0, EXCERPT_LENGTH).join("")}…`
    : flat;
}

/**
 * 会話を消したときの操作の記録の対象の名前。議案と、会話の始まった日時（日本時間）だけ。
 * 質問と答えの本文は入れない。
 */
export function formatChatConversationAuditLabel(
  billLabel: string | null,
  startedAt: string
): string {
  const time = Date.parse(startedAt);
  const jst = Number.isNaN(time)
    ? startedAt
    : new Date(time + JST_OFFSET_MS)
        .toISOString()
        .replace(/:\d{2}\.\d{3}Z$/, "")
        .replace("T", " ");
  return `${billLabel ?? "（消えた議案）"} の AI チャットの会話（${jst} に始まったもの）`;
}
