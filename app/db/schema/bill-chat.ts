import { sql } from "void/db";
import { check, index, integer, sqliteTable, text } from "void/schema-d1";
import { CHAT_REQUEST_OUTCOMES } from "#src/features/bill-chat/shared/types/chat-values.ts";
import {
  MAX_CHAT_QUESTION_LENGTH,
  MAX_CHAT_STORED_ANSWER_LENGTH,
} from "#src/features/bill-chat/shared/utils/chat-settings.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 議案についての AI チャット（#36）の、質問1回（1往復）ごとの記録。
 *
 * 会話（質問と答えの本文）を残す（2026-12-11 に運営者が決めた）。目的は、答えの誤りを
 * 見つけて解説とプロンプトを直すことと、悪用に気づくこと。見るのは管理者だけで、公開しない。
 * 本文は、ログ・エラーの文言・audit_logs・外のサービスに出さない。
 *
 * IP アドレス・User-Agent・リファラ・名前・連絡先・Cookie の値そのものは持たない。
 * - conversation_id: ブラウザが会話ごとに作る乱数。続きの質問を1つの会話にまとめる
 * - question / answer: 質問と答えの本文。答えは、止めた・失敗したときは届いたところまで
 * - cited_sources: 答えが示した出典の番号（JSON の数の配列）
 * - session_hash: Cookie の値（乱数）の SHA-256。回数の上限（1時間・24時間）を
 *   数えるためだけに使い、24時間たったら消す（bill-chat/shared/utils/chat-settings.ts）
 * - 行そのものは、CHAT_RETENTION_DAYS（90日）たったら消す。管理者が会話ごとに消すこともできる
 * 列を足すときは、運営者に確かめ、先にプライバシーポリシーを書き換える。
 */
export const chatRequests = sqliteTable(
  "chat_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 質問された議案。議案が消えても、使った量の記録は残す。
    billId: integer("bill_id").references(() => bills.id, {
      onDelete: "set null",
    }),
    conversationId: text("conversation_id").notNull(),
    sessionHash: text("session_hash"),
    question: text("question").notNull(),
    answer: text("answer"),
    citedSources: text("cited_sources"),
    modelId: text("model_id").notNull(),
    outcome: text("outcome", { enum: CHAT_REQUEST_OUTCOMES })
      .notNull()
      .default("running"),
    // 失敗したときのエラーの種類（「APICallError（HTTP 529）」など。こちらで作る短い文）。
    errorKind: text("error_kind"),
    createdAt: text("created_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    // 答えを作り始めてから終わるまでの時間（ミリ秒）。
    durationMs: integer("duration_ms"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    cacheWriteTokens: integer("cache_write_tokens"),
    reasoningTokens: integer("reasoning_tokens"),
    // おおよその費用（100万分の1ドル）。分からないときは空。
    estimatedCostMicroUsd: integer("estimated_cost_micro_usd"),
  },
  (table) => [
    index("chat_requests_created_at_idx").on(table.createdAt),
    index("chat_requests_conversation_idx").on(
      table.conversationId,
      table.createdAt
    ),
    index("chat_requests_bill_created_at_idx").on(
      table.billId,
      table.createdAt
    ),
    index("chat_requests_session_created_at_idx").on(
      table.sessionHash,
      table.createdAt
    ),
    check(
      "chat_requests_outcome_check",
      isOneOf(table.outcome, CHAT_REQUEST_OUTCOMES)
    ),
    check(
      "chat_requests_session_hash_check",
      sql`${table.sessionHash} is null or length(${table.sessionHash}) = 64`
    ),
    check(
      "chat_requests_conversation_id_check",
      sql`length(${table.conversationId}) = 36`
    ),
    check(
      "chat_requests_question_check",
      sql`length(${table.question}) between 1 and ${sql.raw(String(MAX_CHAT_QUESTION_LENGTH))}`
    ),
    check(
      "chat_requests_answer_check",
      sql`${table.answer} is null or length(${table.answer}) <= ${sql.raw(String(MAX_CHAT_STORED_ANSWER_LENGTH))}`
    ),
    check(
      "chat_requests_error_kind_check",
      sql`${table.errorKind} is null or length(${table.errorKind}) <= 100`
    ),
  ]
);
