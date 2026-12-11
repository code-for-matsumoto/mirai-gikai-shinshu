import { chatRequests } from "@schema";
import { sql } from "void/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { searchPublishedBills } from "#src/features/search/server/repositories/bill-search-repository.ts";
import { loadSiteUpdates } from "#src/features/site-updates/server/services/site-updates.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { seedChatBills } from "../services/fixtures/seed-chat-bills.ts";
import { pruneChatRequests } from "../services/prune-chat-requests.ts";
import {
  countChatConversations,
  countChatUsage,
  deleteChatConversation,
  findBillsWithChats,
  findChatConversationsForAdmin,
  findChatConversationTurns,
  finishChatRequest,
  insertChatRequest,
  insertRefusedChatRequest,
  summarizeChatUsage,
} from "./chat-request-repository.ts";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const CONVERSATION_A = "0f8e2b9c-3d4a-4b5c-8d6e-7f8091a2b3c4";
const CONVERSATION_B = "1a2b3c4d-5e6f-4a7b-9c8d-0e1f2a3b4c5d";
const NOW = new Date("2026-12-11T03:00:00Z"); // 日本時間 12時
const TODAY = "2026-12-10T15:00:00Z"; // 日本時間の今日の0時
const DAY_MS = 24 * 60 * 60 * 1000;

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

const NO_USAGE = {
  errorKind: null,
  answer: null,
  citedSources: [],
  usage: null,
  estimatedCostMicroUsd: null,
  durationMs: 10,
  finishedAt: NOW,
};

describe("chat-request-repository", () => {
  let testDb: TestDb;
  let billId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    billId = (await seedChatBills(testDb.db)).withExplanationId;
  });

  beforeEach(async () => {
    await testDb.db.delete(chatRequests);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function insert(
    sessionHash: string,
    at: Date,
    options: { conversationId?: string; question?: string } = {}
  ) {
    return insertChatRequest(testDb.db, {
      billId,
      conversationId: options.conversationId ?? CONVERSATION_A,
      sessionHash,
      question: options.question ?? "見本の質問",
      modelId: "claude-haiku-5-5",
      now: at,
    });
  }

  it("IP アドレス・User-Agent・リファラ・Cookie の値の列を持たない", async () => {
    const columns = await testDb.db.all<{ name: string }>(
      sql`select name from pragma_table_info('chat_requests')`
    );
    const names = columns.map((column) => column.name);
    expect(names).toContain("question");
    expect(names).toContain("answer");
    for (const name of names) {
      expect(name).not.toMatch(/ip|agent|referr?er|cookie|token$|email|name/);
    }
  });

  it("質問と答えの本文・示した出典の番号・使った量を残す", async () => {
    const id = await insert(HASH_A, NOW, { question: "いつから？" });
    await finishChatRequest(testDb.db, id, {
      ...NO_USAGE,
      outcome: "answered",
      answer: "4月1日からです[出典2]。",
      citedSources: [2],
      usage: {
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        reasoningTokens: null,
      },
      estimatedCostMicroUsd: 150,
    });
    const [row] = await findChatConversationTurns(testDb.db, CONVERSATION_A);
    expect(row).toMatchObject({
      billId,
      conversationId: CONVERSATION_A,
      sessionHash: HASH_A,
      question: "いつから？",
      answer: "4月1日からです[出典2]。",
      citedSources: "[2]",
      outcome: "answered",
      inputTokens: 1000,
      estimatedCostMicroUsd: 150,
    });
  });

  it("セッションの1時間・24時間と、サイトの1分・今日の数を数える（断ったものは別に数える）", async () => {
    await insert(HASH_A, minutesAgo(0.5));
    await insert(HASH_A, minutesAgo(30));
    await insert(HASH_A, minutesAgo(120));
    await insert(HASH_A, minutesAgo(60 * 25)); // 24時間より前
    await insert(HASH_B, minutesAgo(0.2));
    const finished = await insert(HASH_B, minutesAgo(10));
    await finishChatRequest(testDb.db, finished, {
      ...NO_USAGE,
      outcome: "answered",
      estimatedCostMicroUsd: 150,
    });
    await insertRefusedChatRequest(testDb.db, {
      billId,
      conversationId: CONVERSATION_A,
      sessionHash: HASH_A,
      question: "断られた質問",
      modelId: "claude-haiku-5-5",
      reason: "session_hourly",
      now: minutesAgo(0.1),
    });

    const counts = await countChatUsage(testDb.db, {
      sessionHash: HASH_A,
      now: NOW,
      todayStartedFrom: TODAY,
    });
    expect(counts).toEqual({
      sessionLastHour: 2,
      sessionLastDay: 3,
      siteLastMinute: 2,
      // 25時間前のものは昨日。
      siteToday: 5,
      siteTodayKnownCostMicroUsd: 150,
      siteTodayUnknownCostCount: 4,
      siteTodayRefused: 1,
    });
  });

  it("終わりの記録は、答えを作っている行だけを書き換える", async () => {
    const id = await insert(HASH_A, NOW);
    await finishChatRequest(testDb.db, id, {
      ...NO_USAGE,
      outcome: "aborted",
      answer: "途中まで",
    });
    await finishChatRequest(testDb.db, id, {
      ...NO_USAGE,
      outcome: "answered",
      answer: "書き換え",
    });
    const [row] = await testDb.db.select().from(chatRequests);
    expect(row).toMatchObject({ outcome: "aborted", answer: "途中まで" });
  });

  it("使った量を、ある時刻から数える", async () => {
    const id = await insert(HASH_A, minutesAgo(5));
    await finishChatRequest(testDb.db, id, {
      ...NO_USAGE,
      outcome: "answered",
      usage: {
        inputTokens: 2000,
        outputTokens: 300,
        cacheReadTokens: null,
        cacheWriteTokens: null,
        reasoningTokens: null,
      },
      estimatedCostMicroUsd: 350,
    });
    await insert(HASH_A, minutesAgo(3));
    await insert(HASH_A, minutesAgo(60 * 30));
    await insertRefusedChatRequest(testDb.db, {
      billId,
      conversationId: CONVERSATION_A,
      sessionHash: HASH_A,
      question: "断られた質問",
      modelId: "claude-haiku-5-5",
      reason: "site_busy",
      now: minutesAgo(1),
    });
    expect(await summarizeChatUsage(testDb.db, TODAY)).toEqual({
      requests: 2,
      answered: 1,
      notAnswered: 1,
      refused: 1,
      inputTokens: 2000,
      outputTokens: 300,
      estimatedCostMicroUsd: 350,
    });
  });

  it("管理画面: 会話ごとにまとめ、議案と始まった日時で絞る", async () => {
    await insert(HASH_A, minutesAgo(30), { question: "最初の質問" });
    await insert(HASH_A, minutesAgo(20), { question: "続きの質問" });
    await insert(HASH_B, minutesAgo(60 * 30), {
      conversationId: CONVERSATION_B,
      question: "昨日の質問",
    });

    const all = await findChatConversationsForAdmin(testDb.db, {
      limit: 10,
      offset: 0,
    });
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({
      conversationId: CONVERSATION_A,
      questions: 2,
      firstQuestion: "最初の質問",
      bill: { id: billId, numberSeries: "governor", number: 1 },
    });
    expect(await countChatConversations(testDb.db, {})).toBe(2);

    const today = { startedFrom: TODAY };
    expect(await countChatConversations(testDb.db, today)).toBe(1);
    expect(
      await findChatConversationsForAdmin(testDb.db, {
        ...today,
        limit: 10,
        offset: 0,
      })
    ).toMatchObject([{ conversationId: CONVERSATION_A }]);
    expect(
      await countChatConversations(testDb.db, { startedBefore: TODAY })
    ).toBe(1);
    expect(
      await countChatConversations(testDb.db, { billId: billId + 1 })
    ).toBe(0);
    expect(await findBillsWithChats(testDb.db)).toMatchObject([
      { id: billId, conversations: 2 },
    ]);
  });

  it("公開の読み出し（更新情報・検索）に、会話は出ない", async () => {
    const marker = "会話の目印ほげ";
    const id = await insert(HASH_A, NOW, { question: marker });
    await finishChatRequest(testDb.db, id, {
      ...NO_USAGE,
      outcome: "answered",
      answer: marker,
    });
    expect(JSON.stringify(await loadSiteUpdates(testDb.db, 30))).not.toContain(
      marker
    );
    expect(await searchPublishedBills(testDb.db, [[marker]], 50)).toEqual([]);
  });

  it("管理者が、1つの会話を消せる（ほかの会話は残る）", async () => {
    await insert(HASH_A, minutesAgo(30));
    await insert(HASH_A, minutesAgo(20));
    await insert(HASH_B, minutesAgo(10), { conversationId: CONVERSATION_B });
    expect(await deleteChatConversation(testDb.db, CONVERSATION_A)).toBe(2);
    expect(await findChatConversationTurns(testDb.db, CONVERSATION_A)).toEqual(
      []
    );
    expect(
      await findChatConversationTurns(testDb.db, CONVERSATION_B)
    ).toHaveLength(1);
    expect(await deleteChatConversation(testDb.db, CONVERSATION_A)).toBe(0);
  });

  it("片づけ: 24時間より前のハッシュを消し、90日より前の行（本文を含む）を消す", async () => {
    await insert(HASH_A, minutesAgo(60));
    await insert(HASH_A, minutesAgo(60 * 25));
    await insert(HASH_B, new Date(NOW.getTime() - 89 * DAY_MS));
    await insert(HASH_B, new Date(NOW.getTime() - 91 * DAY_MS), {
      question: "90日より前の質問",
    });
    const result = await pruneChatRequests(testDb.db, NOW);
    expect(result).toEqual({ clearedSessionHashes: 3, deletedRequests: 1 });
    const rows = await testDb.db
      .select({
        sessionHash: chatRequests.sessionHash,
        question: chatRequests.question,
      })
      .from(chatRequests)
      .orderBy(chatRequests.createdAt);
    expect(rows.map((row) => row.sessionHash)).toEqual([null, null, HASH_A]);
    expect(rows.map((row) => row.question)).not.toContain("90日より前の質問");
  });
});
