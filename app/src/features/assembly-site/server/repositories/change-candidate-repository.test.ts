import { billChangeCandidates, bills } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { BillFieldChange } from "../../shared/types/bill-change-candidate-values.ts";
import {
  applyChangeCandidates,
  countPendingCandidates,
  countPendingCandidatesBySession,
  dismissChangeCandidates,
  findPendingCandidateIdsBySession,
  findPendingCandidatesForAdmin,
  findRecentlyDismissedCandidatesForAdmin,
  restoreDismissedCandidate,
} from "./change-candidate-repository.ts";

const PAGE = "https://www.pref.nagano.lg.jp/gikai/example/bills.html";
const DECISION: BillFieldChange[] = [
  { field: "decidedOn", from: null, to: "2026-12-11" },
  { field: "result", from: null, to: "passed_as_is" },
];

let testDb: TestDb;
let sessionId: number;
let otherSessionId: number;
let nextNumber = 1;

beforeAll(async () => {
  testDb = await createTestDb();
  const session = await createAssemblySession(testDb.db, {
    kind: "regular",
    year: 2026,
    month: 11,
    sourceUrl: PAGE,
  });
  const other = await createAssemblySession(testDb.db, {
    kind: "regular",
    year: 2026,
    month: 9,
    sourceUrl: PAGE,
  });
  sessionId = session.id;
  otherSessionId = other.id;
});

afterAll(async () => {
  await testDb.dispose();
});

beforeEach(async () => {
  await testDb.db.delete(billChangeCandidates);
});

/** 公開済みの議案を作り、判断待ちの候補を付ける。 */
async function publishedBillWithCandidate(
  changes: BillFieldChange[] = DECISION,
  session = sessionId
) {
  const bill = await createBill(testDb.db, {
    sessionId: session,
    numberSeries: "governor",
    number: nextNumber++,
    title: "令和8年度長野県一般会計補正予算（第5号）案",
    kind: "budget",
    submitter: "governor",
    introducedOn: "2026-11-26",
    sourceUrl: PAGE,
  });
  await updateBillPublishStatus(testDb.db, bill.id, "published");
  const [candidate] = await testDb.db
    .insert(billChangeCandidates)
    .values({ billId: bill.id, changes, sourceUrl: PAGE })
    .returning();
  return { bill, candidate };
}

async function billById(id: number) {
  const [row] = await testDb.db.select().from(bills).where(eq(bills.id, id));
  return row;
}

async function candidateById(id: number) {
  const [row] = await testDb.db
    .select()
    .from(billChangeCandidates)
    .where(eq(billChangeCandidates.id, id));
  return row;
}

describe("findPendingCandidatesForAdmin・数える関数", () => {
  it("判断待ちの候補を、議案と会期を付けて返し、会期ごとに数える", async () => {
    const a = await publishedBillWithCandidate();
    const b = await publishedBillWithCandidate(DECISION, otherSessionId);
    await dismissChangeCandidates(testDb.db, [b.candidate.id]);

    const pending = await findPendingCandidatesForAdmin(testDb.db);
    expect(pending.map((row) => row.id)).toEqual([a.candidate.id]);
    expect(pending[0]).toMatchObject({
      changes: DECISION,
      sourceUrl: PAGE,
      bill: { id: a.bill.id, publishStatus: "published", decidedOn: null },
      session: { id: sessionId, year: 2026, month: 11 },
    });
    expect(
      await findPendingCandidatesForAdmin(testDb.db, {
        sessionId: otherSessionId,
      })
    ).toEqual([]);
    expect(await countPendingCandidates(testDb.db)).toBe(1);
    expect(await countPendingCandidatesBySession(testDb.db)).toEqual(
      new Map([[sessionId, 1]])
    );
    expect(
      (await findRecentlyDismissedCandidatesForAdmin(testDb.db)).map(
        (row) => row.id
      )
    ).toEqual([b.candidate.id]);
  });
});

describe("applyChangeCandidates", () => {
  it("議決日と結果をいっしょに反映し、候補を反映済みにする", async () => {
    const { bill, candidate } = await publishedBillWithCandidate();
    const result = await applyChangeCandidates(testDb.db, [candidate.id]);

    expect(result).toEqual({
      appliedBillIds: [bill.id],
      applied: 1,
      stale: 0,
      invalid: 0,
      skipped: 0,
    });
    expect(await billById(bill.id)).toMatchObject({
      decidedOn: "2026-12-11",
      result: "passed_as_is",
      publishStatus: "published",
    });
    const updated = await candidateById(candidate.id);
    expect(updated.status).toBe("applied");
    expect(updated.resolvedAt).not.toBeNull();
  });

  it("先に手で直された議案の候補は反映せず、判断待ちのまま残す", async () => {
    const { bill, candidate } = await publishedBillWithCandidate();
    await testDb.db
      .update(bills)
      .set({ decidedOn: "2026-12-10", result: "passed" })
      .where(eq(bills.id, bill.id));

    const result = await applyChangeCandidates(testDb.db, [candidate.id]);
    expect(result).toMatchObject({ applied: 0, stale: 1 });
    expect(await billById(bill.id)).toMatchObject({
      decidedOn: "2026-12-10",
      result: "passed",
    });
    expect((await candidateById(candidate.id)).status).toBe("pending");
  });

  it("すでに変更後の値になっている議案の候補は、書き換えずに反映済みにする", async () => {
    const { bill, candidate } = await publishedBillWithCandidate();
    await testDb.db
      .update(bills)
      .set({ decidedOn: "2026-12-11", result: "passed_as_is" })
      .where(eq(bills.id, bill.id));

    const result = await applyChangeCandidates(testDb.db, [candidate.id]);
    expect(result).toMatchObject({ applied: 1, stale: 0 });
    expect((await candidateById(candidate.id)).status).toBe("applied");
  });

  it("議案の決まりに反する候補は反映しない", async () => {
    const { candidate } = await publishedBillWithCandidate([
      { field: "decidedOn", from: null, to: "2026-12-11" },
    ]);
    const result = await applyChangeCandidates(testDb.db, [candidate.id]);
    expect(result).toMatchObject({ applied: 0, invalid: 1 });
    expect((await candidateById(candidate.id)).status).toBe("pending");
  });

  it("採決の日の候補（100件を超える）を、まとめて反映できる", async () => {
    const created: Awaited<ReturnType<typeof publishedBillWithCandidate>>[] =
      [];
    for (let index = 0; index < 105; index += 1) {
      created.push(await publishedBillWithCandidate());
    }
    const ids = await findPendingCandidateIdsBySession(testDb.db, sessionId);
    expect(ids).toHaveLength(105);

    const result = await applyChangeCandidates(testDb.db, ids);
    expect(result.applied).toBe(105);
    expect(new Set(result.appliedBillIds)).toEqual(
      new Set(created.map(({ bill }) => bill.id))
    );
    const rows = await testDb.db.select().from(bills);
    expect(
      rows
        .filter((row) => created.some(({ bill }) => bill.id === row.id))
        .every((row) => row.result === "passed_as_is")
    ).toBe(true);
    // 105件の議案と候補を1件ずつ作るので、CI では既定の5秒に収まらないことがある。
  }, 30_000);

  it("判断待ちでない候補と、知らない ID は数えるだけで何もしない", async () => {
    const { candidate } = await publishedBillWithCandidate();
    await dismissChangeCandidates(testDb.db, [candidate.id]);
    const result = await applyChangeCandidates(testDb.db, [
      candidate.id,
      999_999,
    ]);
    expect(result).toMatchObject({ applied: 0, skipped: 2 });
    expect((await candidateById(candidate.id)).status).toBe("dismissed");
  });
});

describe("dismissChangeCandidates・restoreDismissedCandidate", () => {
  it("反映しないにした候補を、判断待ちに戻せる", async () => {
    const { candidate } = await publishedBillWithCandidate();
    expect(await dismissChangeCandidates(testDb.db, [candidate.id])).toBe(1);
    expect(await dismissChangeCandidates(testDb.db, [candidate.id])).toBe(0);
    expect((await candidateById(candidate.id)).status).toBe("dismissed");

    expect(await restoreDismissedCandidate(testDb.db, candidate.id)).toBe(
      "restored"
    );
    const restored = await candidateById(candidate.id);
    expect(restored.status).toBe("pending");
    expect(restored.resolvedAt).toBeNull();
    expect(await restoreDismissedCandidate(testDb.db, candidate.id)).toBe(
      "not_found"
    );
  });

  it("その議案に新しい判断待ちの候補があれば、反映しないとした記録を消す", async () => {
    const { bill, candidate } = await publishedBillWithCandidate();
    await dismissChangeCandidates(testDb.db, [candidate.id]);
    await testDb.db.insert(billChangeCandidates).values({
      billId: bill.id,
      changes: [{ field: "decidedOn", from: null, to: "2026-12-12" }],
      sourceUrl: PAGE,
    });

    expect(await restoreDismissedCandidate(testDb.db, candidate.id)).toBe(
      "forgotten"
    );
    expect(await candidateById(candidate.id)).toBeUndefined();
  });
});
