import { billInterviews, interviewResponses, interviewSettings } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { findAssemblySessionByTerm } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { seedChatBills } from "#src/features/bill-chat/server/services/fixtures/seed-chat-bills.ts";
import { findBillByNumber } from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createInterview,
  findInterviewCandidateBills,
  findInterviewForAdmin,
  findInterviewIntakeSetting,
  findInterviewsForAdmin,
  findOpenInterviewForPublic,
  findOpenInterviewPathSources,
  isInterviewIntakeAccepting,
  isInterviewOpenForBill,
  saveInterviewSettings,
  setInterviewIntakeAccepting,
  setInterviewStatus,
} from "./interview-repository.ts";
import { insertInterviewResponse } from "./interview-response-repository.ts";

const PILLARS = ["柱1", "柱2", "柱3"];
const KEY = {
  sessionKind: "regular" as const,
  year: 2026,
  month: 11,
  numberSeries: "governor" as const,
};

describe("interview-repository", () => {
  let testDb: TestDb;
  /** 公開していて、公開している解説がある議案（第1号）。 */
  let billId: number;
  /** 公開していて、解説がない議案（第2号）。 */
  let noExplanationId: number;
  /** 下書きの議案（第3号。解説は公開してある）。 */
  let draftBillId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    ({ withExplanationId: billId } = await seedChatBills(testDb.db));
    const session = await findAssemblySessionByTerm(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
    });
    const find = async (number: number) =>
      (
        await findBillByNumber(testDb.db, {
          sessionId: session?.id ?? 0,
          numberSeries: "governor",
          number,
        })
      )?.id ?? 0;
    noExplanationId = await find(2);
    draftBillId = await find(3);
  });

  beforeEach(async () => {
    await testDb.db.delete(billInterviews);
    await testDb.db.delete(interviewSettings);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開していて、公開している解説がある議案にだけ、インタビューを作る（閉じたまま）", async () => {
    expect(await createInterview(testDb.db, noExplanationId)).toBeNull();
    expect(await createInterview(testDb.db, draftBillId)).toBeNull();
    const id = await createInterview(testDb.db, billId);
    expect(id).not.toBeNull();
    // 2回目は、同じインタビューを返す。
    expect(await createInterview(testDb.db, billId)).toBe(id);
    const found = await findInterviewForAdmin(testDb.db, id as number);
    expect(found?.interview.status).toBe("closed");
    expect(found?.bill.hasPublishedExplanation).toBe(true);
  });

  it("候補の議案は、公開していて、公開している解説があり、まだ設定していないもの", async () => {
    const before = await findInterviewCandidateBills(testDb.db);
    expect(before.map((bill) => bill.id)).toEqual([billId]);
    await createInterview(testDb.db, billId);
    expect(await findInterviewCandidateBills(testDb.db)).toEqual([]);
  });

  it("聞きたいことと柱がそろうまで開けない。そろえば開け、閉じられる", async () => {
    const id = (await createInterview(testDb.db, billId)) as number;
    const now = new Date("2026-12-11T00:00:00Z");
    expect(await setInterviewStatus(testDb.db, id, "open", "管理者", now)).toBe(
      false
    );
    await saveInterviewSettings(
      testDb.db,
      id,
      { goal: "聞きたいこと", pillars: ["柱1", "柱2"] },
      "管理者"
    );
    expect(await setInterviewStatus(testDb.db, id, "open", "管理者", now)).toBe(
      false
    );
    await saveInterviewSettings(
      testDb.db,
      id,
      { goal: "聞きたいこと", pillars: PILLARS },
      "管理者"
    );
    expect(await setInterviewStatus(testDb.db, id, "open", "管理者", now)).toBe(
      true
    );
    // 同じ状態にもう一度しても、変わったことにしない。
    expect(await setInterviewStatus(testDb.db, id, "open", "管理者", now)).toBe(
      false
    );
    // 開いている間は、開く条件を満たさない設定を保存しない。
    expect(
      await saveInterviewSettings(
        testDb.db,
        id,
        { goal: "", pillars: PILLARS },
        "管理者"
      )
    ).toBe(false);
    expect(
      await setInterviewStatus(testDb.db, id, "closed", "管理者", now)
    ).toBe(true);
    const found = await findInterviewForAdmin(testDb.db, id);
    expect(found?.interview.status).toBe("closed");
    expect(found?.interview.closedAt).toBe("2026-12-11T00:00:00Z");
  });

  it("公開ページ用の読み出しは、開いているインタビューの聞きたいことと柱だけを返し、回答を返さない", async () => {
    const id = (await createInterview(testDb.db, billId)) as number;
    await saveInterviewSettings(
      testDb.db,
      id,
      { goal: "聞きたいこと", pillars: PILLARS },
      "管理者"
    );
    // 閉じている間は返さない。
    expect(await findOpenInterviewForPublic(testDb.db, billId)).toBeNull();
    expect(await isInterviewOpenForBill(testDb.db, { ...KEY, number: 1 })).toBe(
      false
    );

    await setInterviewStatus(testDb.db, id, "open", "管理者", new Date());
    await insertInterviewResponse(testDb.db, {
      interviewId: id,
      transcript: Array.from({ length: 5 }, () => [
        { role: "interviewer" as const, content: "質問" },
        { role: "participant" as const, content: "回答の目印" },
      ]).flat(),
      summary: "要約の目印",
      stance: null,
      consentVersion: "2026-12-11",
      now: new Date(),
    });
    const publicInterview = await findOpenInterviewForPublic(testDb.db, billId);
    expect(publicInterview).toEqual({
      id,
      goal: "聞きたいこと",
      pillars: PILLARS,
    });
    expect(JSON.stringify(publicInterview)).not.toContain("目印");
    expect(await isInterviewOpenForBill(testDb.db, { ...KEY, number: 1 })).toBe(
      true
    );
    await testDb.db.delete(interviewResponses);
  });

  it("下書きの議案のインタビューは、開いていても入口を出さない", async () => {
    // 公開しているあいだに開いたインタビューの議案が、あとで下書きに戻った場合を作る。
    await testDb.db.insert(billInterviews).values({
      billId: draftBillId,
      status: "open",
      goal: "聞きたいこと",
      pillars: PILLARS,
      openedAt: "2026-12-11T00:00:00Z",
    });
    expect(await isInterviewOpenForBill(testDb.db, { ...KEY, number: 3 })).toBe(
      false
    );
  });

  it("サイト全体の受け付けを止めると、入口を出さない。止める・再開は、変わったときだけ true", async () => {
    const id = (await createInterview(testDb.db, billId)) as number;
    await saveInterviewSettings(
      testDb.db,
      id,
      { goal: "聞きたいこと", pillars: PILLARS },
      "管理者"
    );
    await setInterviewStatus(testDb.db, id, "open", "管理者", new Date());
    // 設定の行がなければ、受け付けている。
    expect(await isInterviewIntakeAccepting(testDb.db)).toBe(true);
    expect(await setInterviewIntakeAccepting(testDb.db, true, "管理者")).toBe(
      true
    );
    expect(await setInterviewIntakeAccepting(testDb.db, true, "管理者")).toBe(
      false
    );
    expect(await setInterviewIntakeAccepting(testDb.db, false, "管理者")).toBe(
      true
    );
    expect(await setInterviewIntakeAccepting(testDb.db, false, "管理者")).toBe(
      false
    );
    expect(await isInterviewIntakeAccepting(testDb.db)).toBe(false);
    expect((await findInterviewIntakeSetting(testDb.db)).updatedByName).toBe(
      "管理者"
    );
    expect(await isInterviewOpenForBill(testDb.db, { ...KEY, number: 1 })).toBe(
      false
    );
    // 開いているインタビューのパスは、受け付けを止めても返す（キャッシュを消すため）。
    const sources = await findOpenInterviewPathSources(testDb.db);
    expect(sources.map((source) => source.bill.id)).toEqual([billId]);
  });

  it("管理画面の一覧は、回答の数を判断ごとに数える", async () => {
    const id = (await createInterview(testDb.db, billId)) as number;
    const [list] = await findInterviewsForAdmin(testDb.db);
    expect(list.interview.id).toBe(id);
    expect(list.responses).toEqual({
      total: 0,
      pending: 0,
      included: 0,
      excluded: 0,
      lastSubmittedAt: null,
    });
  });

  it("柱の数が5を超えると、CHECK 制約で保存できない", async () => {
    const id = (await createInterview(testDb.db, billId)) as number;
    await expect(
      testDb.db
        .update(billInterviews)
        .set({ pillars: ["1", "2", "3", "4", "5", "6"] })
        .where(eq(billInterviews.id, id))
    ).rejects.toThrow();
  });
});
