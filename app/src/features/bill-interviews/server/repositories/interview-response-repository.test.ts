import { interviewResponses } from "@schema";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedChatBills } from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { createInterview } from "./interview-repository.ts";
import {
  countInterviewResponses,
  countPendingInterviewResponses,
  deleteInterviewResponse,
  findIncludedInterviewResponses,
  findInterviewResponseForAdmin,
  findInterviewResponsesForAdmin,
  insertInterviewResponse,
  reviewInterviewResponse,
  updateInterviewResponseAiCheck,
} from "./interview-response-repository.ts";

const ACTOR = { id: "admin-1", name: "管理者" };

function transcript(answers: number) {
  return Array.from({ length: answers }, (_, index) => [
    { role: "interviewer" as const, content: `質問${index + 1}` },
    { role: "participant" as const, content: `答え${index + 1}` },
  ]).flat();
}

describe("interview-response-repository", () => {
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
    await testDb.db.delete(interviewResponses);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function insert(summary: string, submittedAt: string) {
    return insertInterviewResponse(testDb.db, {
      interviewId,
      transcript: transcript(5),
      summary,
      stance: "resident",
      consentVersion: "2026-12-11",
      now: new Date(submittedAt),
    });
  }

  it("回答を保存し、答えの数を数え、AI の確認は「まだ」・判断は「確認待ち」で入る", async () => {
    const id = await insert("要約", "2026-12-11T01:00:00Z");
    const response = await findInterviewResponseForAdmin(testDb.db, id);
    expect(response).toMatchObject({
      interviewId,
      answerCount: 5,
      stance: "resident",
      aiCheckStatus: "pending",
      aiFlags: [],
      reviewStatus: "pending",
      submittedAt: "2026-12-11T01:00:00Z",
    });
    expect(response?.transcript).toHaveLength(10);
    expect(await countPendingInterviewResponses(testDb.db)).toBe(1);
  });

  it("答えが5つより少ない・対話が長すぎる回答は、CHECK 制約で保存できない", async () => {
    await expect(
      insertInterviewResponse(testDb.db, {
        interviewId,
        transcript: transcript(4),
        summary: "要約",
        stance: null,
        consentVersion: "2026-12-11",
        now: new Date(),
      })
    ).rejects.toThrow();
    await expect(
      insertInterviewResponse(testDb.db, {
        interviewId,
        transcript: transcript(9),
        summary: "要約",
        stance: null,
        consentVersion: "2026-12-11",
        now: new Date(),
      })
    ).rejects.toThrow();
  });

  it("AI の確認の結果を書く", async () => {
    const id = await insert("要約", "2026-12-11T01:00:00Z");
    await updateInterviewResponseAiCheck(testDb.db, id, {
      status: "done",
      flags: ["personal_info"],
      errorKind: null,
      checkedAt: new Date("2026-12-11T01:00:05Z"),
    });
    expect(await findInterviewResponseForAdmin(testDb.db, id)).toMatchObject({
      aiCheckStatus: "done",
      aiFlags: ["personal_info"],
      aiCheckedAt: "2026-12-11T01:00:05Z",
    });
  });

  it("含める・含めないは、変わったときだけ true。含めたものだけをレポートの材料として返す", async () => {
    const first = await insert("1件目", "2026-12-11T01:00:00Z");
    const second = await insert("2件目", "2026-12-11T02:00:00Z");
    const now = new Date("2026-12-11T03:00:00Z");
    expect(
      await reviewInterviewResponse(testDb.db, first, "included", ACTOR, now)
    ).toBe(true);
    expect(
      await reviewInterviewResponse(testDb.db, first, "included", ACTOR, now)
    ).toBe(false);
    expect(
      await reviewInterviewResponse(testDb.db, second, "excluded", ACTOR, now)
    ).toBe(true);
    const included = await findIncludedInterviewResponses(
      testDb.db,
      interviewId
    );
    expect(included.map((response) => response.summary)).toEqual(["1件目"]);
    expect(
      await countInterviewResponses(testDb.db, {
        interviewId,
        reviewStatus: "excluded",
      })
    ).toBe(1);
    expect(await countPendingInterviewResponses(testDb.db)).toBe(0);
    expect(await findInterviewResponseForAdmin(testDb.db, first)).toMatchObject(
      { reviewedByName: "管理者", reviewedAt: "2026-12-11T03:00:00Z" }
    );
  });

  it("一覧は新しい順で、要約の頭だけを返し、対話を返さない", async () => {
    await insert("古い要約", "2026-12-11T01:00:00Z");
    await insert("新".repeat(100), "2026-12-11T02:00:00Z");
    const list = await findInterviewResponsesForAdmin(testDb.db, {
      interviewId,
      limit: 10,
      offset: 0,
    });
    expect(list.map((item) => item.summaryHead.slice(0, 1))).toEqual([
      "新",
      "古",
    ]);
    expect(list[0].summaryHead).toHaveLength(80);
    expect(list[0]).not.toHaveProperty("transcript");
  });

  it("1件ずつ消せる。消した回答の番号と受け付けた日時を返す", async () => {
    const id = await insert("要約", "2026-12-11T01:00:00Z");
    expect(await deleteInterviewResponse(testDb.db, id)).toEqual({
      id,
      interviewId,
      submittedAt: "2026-12-11T01:00:00Z",
    });
    expect(await findInterviewResponseForAdmin(testDb.db, id)).toBeNull();
    expect(await deleteInterviewResponse(testDb.db, id)).toBeNull();
  });
});
