import { z } from "zod";
import {
  normalizeReportPagePath,
  parseReportablePagePath,
} from "#src/features/error-reports/shared/utils/report-page-path.ts";
import type { ChatRole } from "../types/chat-values.ts";
import {
  CHAT_CONVERSATION_ID_PATTERN,
  MAX_CHAT_HISTORY_ANSWER_LENGTH,
  MAX_CHAT_HISTORY_EXCHANGES,
  MAX_CHAT_QUESTION_LENGTH,
  MAX_CHAT_TOTAL_LENGTH,
} from "./chat-settings.ts";

/*
 * AI チャットの API（POST /api/chat）に送る値。公開ページの欄（ブラウザ）と、
 * API（サーバー）の両方で使う。
 *
 * 質問と答えの本文は、ログ・エラーの文言に出さない（DB には残す。AGENTS.md の
 * 「AI チャット」）。入力の誤りの知らせは、ここに書いた決まった文だけにし、
 * 送られてきた値を含めない。
 */

export type ChatMessage = { role: ChatRole; content: string };

export type ChatInput = {
  /** 議案のページのパス（`/sessions/2026-11-regular/bills/governor-1`）。 */
  pagePath: string;
  sessionSlug: string;
  billSlug: string;
  /**
   * 会話のまとまりの鍵。ブラウザが会話ごとに作る乱数（UUID v4）。同じページでの続きの
   * 質問を、管理画面で1つの会話として見るためだけに使う。
   */
  conversationId: string;
  /** これまでのやりとりと、いまの質問（最後）。質問から始まり、質問で終わる。 */
  messages: ChatMessage[];
};

export const CHAT_QUESTION_REQUIRED_MESSAGE = "質問を書いてください";
export const CHAT_QUESTION_TOO_LONG_MESSAGE = `質問は${MAX_CHAT_QUESTION_LENGTH}文字までにしてください`;

/** 改行を LF にそろえる。 */
function normalizeNewlines(value: unknown): unknown {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value;
}

/** 質問の決まり。送る前（ブラウザ）にも、API で受けたときにも確かめる。 */
export const chatQuestionSchema = z.preprocess(
  normalizeNewlines,
  z
    .string({ error: CHAT_QUESTION_REQUIRED_MESSAGE })
    .trim()
    .min(1, { error: CHAT_QUESTION_REQUIRED_MESSAGE })
    .max(MAX_CHAT_QUESTION_LENGTH, { error: CHAT_QUESTION_TOO_LONG_MESSAGE })
);

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.preprocess(normalizeNewlines, z.string().trim().min(1)),
});

const inputSchema = z.object({
  pagePath: z.string(),
  conversationId: z.string().regex(CHAT_CONVERSATION_ID_PATTERN),
  messages: z
    .array(messageSchema)
    .min(1)
    .max(MAX_CHAT_HISTORY_EXCHANGES * 2 + 1),
});

export type ReadChatInputResult =
  | { ok: true; value: ChatInput }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "page_not_found" };

/**
 * 会話の形を確かめる。質問から始まり、質問と答えが交互に並び、質問で終わる。
 * 質問・答え・全体の長さが上限の中にある。
 */
export function isValidConversation(messages: readonly ChatMessage[]): boolean {
  if (messages.length === 0 || messages.length % 2 === 0) {
    return false;
  }
  let total = 0;
  for (const [index, message] of messages.entries()) {
    const expected: ChatRole = index % 2 === 0 ? "user" : "assistant";
    if (message.role !== expected) {
      return false;
    }
    const limit =
      message.role === "user"
        ? MAX_CHAT_QUESTION_LENGTH
        : MAX_CHAT_HISTORY_ANSWER_LENGTH;
    if (message.content.length > limit) {
      return false;
    }
    total += message.content.length;
  }
  return total <= MAX_CHAT_TOTAL_LENGTH;
}

/**
 * API に送られてきた JSON を読む。形が違えば invalid、議案のページのパスでなければ
 * page_not_found（ページが実際に公開されているかは、DB で確かめる）。
 */
export function readChatInput(json: unknown): ReadChatInputResult {
  const parsed = inputSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  const messages = parsed.data.messages;
  if (!isValidConversation(messages)) {
    return { ok: false, reason: "invalid" };
  }
  const pagePath = normalizeReportPagePath(parsed.data.pagePath);
  const page = pagePath === null ? null : parseReportablePagePath(pagePath);
  if (pagePath === null || page?.kind !== "bill") {
    return { ok: false, reason: "page_not_found" };
  }
  return {
    ok: true,
    value: {
      pagePath,
      sessionSlug: page.sessionSlug,
      billSlug: page.billSlug,
      conversationId: parsed.data.conversationId,
      messages,
    },
  };
}

/** これまでのやりとりの1つ（ブラウザのメモリにだけ持つ）。 */
export type ChatExchange = { question: string; answer: string };

/**
 * ブラウザが送る会話を組み立てる。これまでのやりとりのうち、新しいものから
 * MAX_CHAT_HISTORY_EXCHANGES 個まで、全体の長さの上限に収まるだけを、古い順に並べ、
 * 最後にいまの質問を置く。長い答えは頭から上限の長さまでにする。
 */
export function buildChatMessages(
  history: readonly ChatExchange[],
  question: string
): ChatMessage[] {
  const picked: ChatMessage[][] = [];
  let total = question.length;
  for (const exchange of history.slice(-MAX_CHAT_HISTORY_EXCHANGES).reverse()) {
    const answer = exchange.answer
      .trim()
      .slice(0, MAX_CHAT_HISTORY_ANSWER_LENGTH)
      .trim();
    const asked = exchange.question.trim();
    if (
      answer === "" ||
      asked === "" ||
      asked.length > MAX_CHAT_QUESTION_LENGTH
    ) {
      continue;
    }
    if (total + asked.length + answer.length > MAX_CHAT_TOTAL_LENGTH) {
      break;
    }
    total += asked.length + answer.length;
    picked.unshift([
      { role: "user", content: asked },
      { role: "assistant", content: answer },
    ]);
  }
  return [...picked.flat(), { role: "user", content: question }];
}
