import { bills, chatRequests } from "@schema";
import { and, asc, desc, eq, gte, inArray, ne, type SQL, sql } from "void/db";
import type { AiUsage } from "#src/features/ai/shared/types/ai-usage.ts";
import { toDbTimestamp } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { Database } from "#src/lib/database.ts";
import type { ChatRequestOutcome } from "../../shared/types/chat-values.ts";
import type {
  ChatLimitReason,
  ChatUsageCounts,
} from "../../shared/utils/decide-chat-intake.ts";

/*
 * AI チャットの質問1回（1往復）ごとの記録（chat_requests）。質問と答えの本文を持つ
 * （2026-12-11 に運営者が決めた）。本文を読むのは管理画面（/admin/chats）だけ。
 * 公開ページ・更新情報のフィードからは読まない。
 */

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * 上限を判断するための数を数える。セッションの数は、ハッシュの一致で数える。
 * 上限で断った質問（refused）は、siteTodayRefused のほかには数えない。
 * todayStartedFrom は、日本時間の今日の0時（DB の時刻の形）。
 */
export async function countChatUsage(
  db: Database,
  input: { sessionHash: string; now: Date; todayStartedFrom: string }
): Promise<ChatUsageCounts> {
  const hourAgo = toDbTimestamp(new Date(input.now.getTime() - HOUR_MS));
  const dayAgo = toDbTimestamp(new Date(input.now.getTime() - DAY_MS));
  const minuteAgo = toDbTimestamp(new Date(input.now.getTime() - MINUTE_MS));
  const today = input.todayStartedFrom;
  // 「直近1分」が日本時間の0時をまたぐときも数えられるように、今日の0時と1分前の
  // 早い方から読み、条件ごとに数える。
  const siteFrom = today < minuteAgo ? today : minuteAgo;
  const isToday = sql`${chatRequests.createdAt} >= ${today}`;
  const isAnswer = sql`${chatRequests.outcome} <> 'refused'`;
  const [session, site] = await db.batch([
    db
      .select({
        lastHour: sql<number>`coalesce(sum(case when ${chatRequests.createdAt} >= ${hourAgo} then 1 else 0 end), 0)`,
        lastDay: sql<number>`count(*)`,
      })
      .from(chatRequests)
      .where(
        and(
          eq(chatRequests.sessionHash, input.sessionHash),
          gte(chatRequests.createdAt, dayAgo),
          ne(chatRequests.outcome, "refused")
        )
      ),
    db
      .select({
        lastMinute: sql<number>`coalesce(sum(case when ${isAnswer} and ${chatRequests.createdAt} >= ${minuteAgo} then 1 else 0 end), 0)`,
        today: sql<number>`coalesce(sum(case when ${isAnswer} and ${isToday} then 1 else 0 end), 0)`,
        knownCost: sql<number>`coalesce(sum(case when ${isAnswer} and ${isToday} then ${chatRequests.estimatedCostMicroUsd} else 0 end), 0)`,
        unknownCost: sql<number>`coalesce(sum(case when ${isAnswer} and ${isToday} and ${chatRequests.estimatedCostMicroUsd} is null then 1 else 0 end), 0)`,
        refused: sql<number>`coalesce(sum(case when ${isAnswer} then 0 when ${isToday} then 1 else 0 end), 0)`,
      })
      .from(chatRequests)
      .where(gte(chatRequests.createdAt, siteFrom)),
  ]);
  return {
    sessionLastHour: Number(session[0]?.lastHour ?? 0),
    sessionLastDay: Number(session[0]?.lastDay ?? 0),
    siteLastMinute: Number(site[0]?.lastMinute ?? 0),
    siteToday: Number(site[0]?.today ?? 0),
    siteTodayKnownCostMicroUsd: Number(site[0]?.knownCost ?? 0),
    siteTodayUnknownCostCount: Number(site[0]?.unknownCost ?? 0),
    siteTodayRefused: Number(site[0]?.refused ?? 0),
  };
}

export type ChatRequestStart = {
  billId: number | null;
  conversationId: string;
  sessionHash: string;
  /** いまの質問の本文。 */
  question: string;
  modelId: string;
  now: Date;
};

/** 質問を受け付けて、答えを作り始めた記録を足す。行の ID を返す。 */
export async function insertChatRequest(
  db: Database,
  input: ChatRequestStart
): Promise<number> {
  const [row] = await db
    .insert(chatRequests)
    .values({
      billId: input.billId,
      conversationId: input.conversationId,
      sessionHash: input.sessionHash,
      question: input.question,
      modelId: input.modelId,
      createdAt: toDbTimestamp(input.now),
    })
    .returning({ id: chatRequests.id });
  return row.id;
}

/** 上限で断った質問を記録する（LLM は呼んでいない）。 */
export async function insertRefusedChatRequest(
  db: Database,
  input: ChatRequestStart & { reason: ChatLimitReason }
): Promise<void> {
  const at = toDbTimestamp(input.now);
  await db.insert(chatRequests).values({
    billId: input.billId,
    conversationId: input.conversationId,
    sessionHash: input.sessionHash,
    question: input.question,
    modelId: input.modelId,
    outcome: "refused",
    errorKind: input.reason,
    createdAt: at,
    finishedAt: at,
    durationMs: 0,
  });
}

export type ChatRequestFinish = {
  outcome: Exclude<ChatRequestOutcome, "running" | "refused">;
  errorKind: string | null;
  /** 答えの本文（届いたところまで）。何も届かなければ null。 */
  answer: string | null;
  /** 答えが示した出典の番号。 */
  citedSources: number[];
  usage: AiUsage | null;
  estimatedCostMicroUsd: number | null;
  durationMs: number;
  finishedAt: Date;
};

/** 答えの終わりを記録する（答えの本文・示した出典の番号・結果の種類・使った量）。 */
export async function finishChatRequest(
  db: Database,
  id: number,
  finish: ChatRequestFinish
): Promise<void> {
  await db
    .update(chatRequests)
    .set({
      outcome: finish.outcome,
      errorKind: finish.errorKind?.slice(0, 100) ?? null,
      answer: finish.answer,
      citedSources:
        finish.citedSources.length === 0
          ? null
          : JSON.stringify(finish.citedSources),
      finishedAt: toDbTimestamp(finish.finishedAt),
      durationMs: finish.durationMs,
      inputTokens: finish.usage?.inputTokens ?? null,
      outputTokens: finish.usage?.outputTokens ?? null,
      cacheReadTokens: finish.usage?.cacheReadTokens ?? null,
      cacheWriteTokens: finish.usage?.cacheWriteTokens ?? null,
      reasoningTokens: finish.usage?.reasoningTokens ?? null,
      estimatedCostMicroUsd: finish.estimatedCostMicroUsd,
    })
    .where(and(eq(chatRequests.id, id), eq(chatRequests.outcome, "running")));
}

export type ChatUsageSummary = {
  /** 答えを作った質問の数（上限で断ったものは入れない）。 */
  requests: number;
  answered: number;
  /** 止めた・失敗した・長さで切れた・終わりを記録できなかったもの。 */
  notAnswered: number;
  /** 上限で断った質問の数（記録したものだけ）。 */
  refused: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostMicroUsd: number;
};

/** 管理画面に出す、ある時刻からの使った量。 */
export async function summarizeChatUsage(
  db: Database,
  startedFrom: string
): Promise<ChatUsageSummary> {
  const [row] = await db
    .select({
      requests: sql<number>`coalesce(sum(case when ${chatRequests.outcome} <> 'refused' then 1 else 0 end), 0)`,
      refused: sql<number>`coalesce(sum(case when ${chatRequests.outcome} = 'refused' then 1 else 0 end), 0)`,
      answered: sql<number>`coalesce(sum(case when ${chatRequests.outcome} = 'answered' then 1 else 0 end), 0)`,
      inputTokens: sql<number>`coalesce(sum(${chatRequests.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${chatRequests.outputTokens}), 0)`,
      estimatedCostMicroUsd: sql<number>`coalesce(sum(${chatRequests.estimatedCostMicroUsd}), 0)`,
    })
    .from(chatRequests)
    .where(gte(chatRequests.createdAt, startedFrom));
  const requests = Number(row?.requests ?? 0);
  const answered = Number(row?.answered ?? 0);
  return {
    requests,
    answered,
    notAnswered: requests - answered,
    refused: Number(row?.refused ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    estimatedCostMicroUsd: Number(row?.estimatedCostMicroUsd ?? 0),
  };
}

/**
 * 古い行の、セッションの値のハッシュを消す（回数を数え終えたもの）。消した行の数を返す。
 */
export async function clearOldChatSessionHashes(
  db: Database,
  input: { createdBefore: Date; limit: number }
): Promise<number> {
  const before = toDbTimestamp(input.createdBefore);
  const updated = await db
    .update(chatRequests)
    .set({ sessionHash: null })
    .where(
      sql`${chatRequests.id} in (
        select old.id from chat_requests as old
        where old.session_hash is not null and old.created_at < ${before}
        order by old.created_at
        limit ${input.limit}
      )`
    )
    .returning({ id: chatRequests.id });
  return updated.length;
}

/** 決まった日数より古い記録（質問と答えの本文を含む）を消す。消した行の数を返す。 */
export async function deleteOldChatRequests(
  db: Database,
  input: { createdBefore: Date; limit: number }
): Promise<number> {
  const before = toDbTimestamp(input.createdBefore);
  const deleted = await db
    .delete(chatRequests)
    .where(
      sql`${chatRequests.id} in (
        select old.id from chat_requests as old
        where old.created_at < ${before}
        order by old.created_at
        limit ${input.limit}
      )`
    )
    .returning({ id: chatRequests.id });
  return deleted.length;
}

// --- 管理画面（/admin/chats）の読み出し ---

export type BillForChat = {
  id: number;
  numberSeries: (typeof bills.$inferSelect)["numberSeries"];
  number: number;
  title: string;
};

export type ChatConversationFilter = {
  billId?: number;
  /** この時刻（DB の時刻の形）以後に始まった会話。 */
  startedFrom?: string;
  /** この時刻より前に始まった会話。 */
  startedBefore?: string;
};

export type ChatConversationSummary = {
  conversationId: string;
  /** 議案（消えていれば null）。 */
  bill: BillForChat | null;
  startedAt: string;
  lastAt: string;
  questions: number;
  refused: number;
  failed: number;
  /** 最初の質問（一覧では頭だけを出す）。 */
  firstQuestion: string;
};

function conversationWhere(filter: ChatConversationFilter): SQL | undefined {
  return filter.billId === undefined
    ? undefined
    : eq(chatRequests.billId, filter.billId);
}

function conversationHaving(filter: ChatConversationFilter): SQL | undefined {
  const conditions: SQL[] = [];
  if (filter.startedFrom !== undefined) {
    conditions.push(
      sql`min(${chatRequests.createdAt}) >= ${filter.startedFrom}`
    );
  }
  if (filter.startedBefore !== undefined) {
    conditions.push(
      sql`min(${chatRequests.createdAt}) < ${filter.startedBefore}`
    );
  }
  return conditions.length === 0 ? undefined : and(...conditions);
}

/** 条件に合う会話の数。 */
export async function countChatConversations(
  db: Database,
  filter: ChatConversationFilter
): Promise<number> {
  const grouped = db
    .select({ conversationId: chatRequests.conversationId })
    .from(chatRequests)
    .where(conversationWhere(filter))
    .groupBy(chatRequests.conversationId)
    .having(conversationHaving(filter))
    .as("grouped");
  const [row] = await db.select({ count: sql<number>`count(*)` }).from(grouped);
  return Number(row?.count ?? 0);
}

/** 会話の一覧（新しく始まった順）。 */
export async function findChatConversationsForAdmin(
  db: Database,
  filter: ChatConversationFilter & { limit: number; offset: number }
): Promise<ChatConversationSummary[]> {
  const startedAt = sql<string>`min(${chatRequests.createdAt})`;
  const rows = await db
    .select({
      conversationId: chatRequests.conversationId,
      billId: sql<number | null>`max(${chatRequests.billId})`,
      startedAt,
      lastAt: sql<string>`max(${chatRequests.createdAt})`,
      questions: sql<number>`count(*)`,
      refused: sql<number>`coalesce(sum(case when ${chatRequests.outcome} = 'refused' then 1 else 0 end), 0)`,
      failed: sql<number>`coalesce(sum(case when ${chatRequests.outcome} = 'failed' then 1 else 0 end), 0)`,
      firstQuestion: sql<string>`(
        select first_turn.question from chat_requests as first_turn
        where first_turn.conversation_id = chat_requests.conversation_id
        order by first_turn.created_at, first_turn.id
        limit 1
      )`,
    })
    .from(chatRequests)
    .where(conversationWhere(filter))
    .groupBy(chatRequests.conversationId)
    .having(conversationHaving(filter))
    .orderBy(desc(startedAt), desc(chatRequests.conversationId))
    .limit(filter.limit)
    .offset(filter.offset);
  const billIds = [
    ...new Set(
      rows.flatMap((row) => (row.billId === null ? [] : [Number(row.billId)]))
    ),
  ];
  const billRows =
    billIds.length === 0
      ? []
      : await db
          .select({
            id: bills.id,
            numberSeries: bills.numberSeries,
            number: bills.number,
            title: bills.title,
          })
          .from(bills)
          .where(inArray(bills.id, billIds));
  const billsById = new Map(billRows.map((bill) => [bill.id, bill]));
  return rows.map((row) => ({
    conversationId: row.conversationId,
    bill:
      row.billId === null ? null : (billsById.get(Number(row.billId)) ?? null),
    startedAt: row.startedAt,
    lastAt: row.lastAt,
    questions: Number(row.questions),
    refused: Number(row.refused),
    failed: Number(row.failed),
    firstQuestion: row.firstQuestion,
  }));
}

/** 会話のある議案（絞り込みの選択肢）。新しい会話のある順。 */
export async function findBillsWithChats(
  db: Database
): Promise<(BillForChat & { conversations: number })[]> {
  const rows = await db
    .select({
      id: bills.id,
      numberSeries: bills.numberSeries,
      number: bills.number,
      title: bills.title,
      conversations: sql<number>`count(distinct ${chatRequests.conversationId})`,
    })
    .from(chatRequests)
    .innerJoin(bills, eq(bills.id, chatRequests.billId))
    .groupBy(bills.id)
    .orderBy(desc(sql`max(${chatRequests.createdAt})`));
  return rows.map((row) => ({
    ...row,
    conversations: Number(row.conversations),
  }));
}

export type ChatTurn = typeof chatRequests.$inferSelect;

/** 1つの会話の、質問と答え（古い順）。なければ空。 */
export async function findChatConversationTurns(
  db: Database,
  conversationId: string
): Promise<ChatTurn[]> {
  return db
    .select()
    .from(chatRequests)
    .where(eq(chatRequests.conversationId, conversationId))
    .orderBy(asc(chatRequests.createdAt), asc(chatRequests.id));
}

/** 1つの会話を消す（管理者が手で消す）。消した行の数を返す。 */
export async function deleteChatConversation(
  db: Database,
  conversationId: string
): Promise<number> {
  const deleted = await db
    .delete(chatRequests)
    .where(eq(chatRequests.conversationId, conversationId))
    .returning({ id: chatRequests.id });
  return deleted.length;
}
