import { interviewRequests } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedChatBills } from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { pruneInterviewRequests } from "../services/prune-interview-requests.ts";
import { createInterview } from "./interview-repository.ts";
import {
  countInterviewUsage,
  finishInterviewRequest,
  insertInterviewRequest,
  recordInterviewSubmit,
  summarizeInterviewUsage,
} from "./interview-request-repository.ts";

const HASH = "a".repeat(64);
const OTHER = "b".repeat(64);
const USAGE = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: null,
};

describe("interview-request-repository", () => {
  let testDb: TestDb;
  let interviewId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    const { withExplanationId } = await seedChatBills(testDb.db);
    interviewId = (await createInterview(
      testDb.db,
      withExplanationId
    )) as number;
  });

  beforeEach(async () => {
    await testDb.db.delete(interviewRequests);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function call(
    kind: "question" | "summary" | "moderation",
    at: string,
    hash: string | null = HASH,
    cost: number | null = 500
  ) {
    const id = await insertInterviewRequest(testDb.db, {
      interviewId,
      kind,
      sessionHash: hash,
      modelId: "claude-haiku-5-5",
      now: new Date(at),
    });
    await finishInterviewRequest(testDb.db, id, {
      outcome: "succeeded",
      errorKind: null,
      usage: USAGE,
      estimatedCostMicroUsd: cost,
      durationMs: 10,
      finishedAt: new Date(at),
    });
  }

  it("セッションとサイト全体の回数・費用を数える（質問と要約だけを回数に入れる）", async () => {
    await call("question", "2026-12-11T00:59:30Z");
    await call("summary", "2026-12-10T23:30:00Z");
    // 確認（送ったあと）は回数に入れないが、費用には入れる。
    await call("moderation", "2026-12-11T00:59:40Z", null, 300);
    // ほかのセッション。費用の分からないもの。
    await call("question", "2026-12-11T00:59:50Z", OTHER, null);
    await recordInterviewSubmit(testDb.db, {
      interviewId,
      sessionHash: HASH,
      now: new Date("2026-12-11T00:10:00Z"),
    });
    const counts = await countInterviewUsage(testDb.db, {
      sessionHash: HASH,
      now: new Date("2026-12-11T01:00:00Z"),
      // 日本時間の12月11日の0時。
      todayStartedFrom: "2026-12-10T15:00:00Z",
    });
    expect(counts).toEqual({
      // 要約は1時間半前なので、直近1時間には入らない。
      sessionLastHour: 1,
      sessionLastDay: 2,
      sessionSubmitsLastDay: 1,
      siteLastMinute: 2,
      siteToday: 3,
      siteTodaySubmits: 1,
      siteTodayKnownCostMicroUsd: 1300,
      siteTodayUnknownCostCount: 1,
    });
  });

  it("使った量をまとめる", async () => {
    await call("question", "2026-12-11T00:00:00Z");
    await recordInterviewSubmit(testDb.db, {
      interviewId,
      sessionHash: HASH,
      now: new Date("2026-12-11T00:10:00Z"),
    });
    expect(
      await summarizeInterviewUsage(testDb.db, "2026-12-10T15:00:00Z")
    ).toEqual({
      calls: 1,
      failed: 0,
      submits: 1,
      inputTokens: 1000,
      outputTokens: 100,
      estimatedCostMicroUsd: 500,
    });
  });

  it("古い行のハッシュを消し、さらに古い行を消す", async () => {
    await call("question", "2026-08-01T00:00:00Z");
    await call("question", "2026-12-09T00:00:00Z");
    await call("question", "2026-12-11T00:00:00Z");
    const result = await pruneInterviewRequests(
      testDb.db,
      new Date("2026-12-11T01:00:00Z")
    );
    expect(result).toEqual({ clearedSessionHashes: 2, deletedRequests: 1 });
    const rows = await testDb.db
      .select({
        createdAt: interviewRequests.createdAt,
        sessionHash: interviewRequests.sessionHash,
      })
      .from(interviewRequests)
      .orderBy(interviewRequests.createdAt);
    expect(rows).toEqual([
      { createdAt: "2026-12-09T00:00:00Z", sessionHash: null },
      { createdAt: "2026-12-11T00:00:00Z", sessionHash: HASH },
    ]);
  });
});
