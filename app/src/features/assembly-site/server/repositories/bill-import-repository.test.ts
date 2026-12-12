import { bills } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { NewBillValues } from "../../shared/utils/plan-bill-import.ts";
import {
  applyBillImportPlan,
  findBillsForImport,
  findChangeCandidatesForImport,
} from "./bill-import-repository.ts";

const PAGE = "https://example.test/governor.html";
const EMPTY_PLAN = {
  creates: [],
  updates: [],
  candidateCreates: [],
  candidateUpdates: [],
  candidateDeletes: [],
  unchanged: 0,
  missing: [],
};

describe("applyBillImportPlan", () => {
  let testDb: TestDb;
  let sessionId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    const session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 2,
      sourceUrl: "https://example.test/r802/index.html",
    });
    sessionId = session.id;
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("D1 の値の数の上限を超えないよう分けて、90件を作り、まとめて更新する", async () => {
    const creates: NewBillValues[] = Array.from({ length: 90 }, (_, index) => ({
      sessionId,
      numberSeries: "governor",
      number: index + 1,
      title: `議案${index + 1}`,
      kind: "unknown",
      submitter: "governor",
      submittingCommittee: null,
      introducedOn: "2026-02-13",
      decidedOn: null,
      result: null,
      sourceUrl: PAGE,
    }));
    await applyBillImportPlan(testDb.db, { ...EMPTY_PLAN, creates }, PAGE);

    const created = await findBillsForImport(testDb.db, [sessionId]);
    expect(created).toHaveLength(90);
    expect(created.every((bill) => bill.publishStatus === "draft")).toBe(true);
    expect(created.every((bill) => bill.kindSetManually === false)).toBe(true);

    await applyBillImportPlan(
      testDb.db,
      {
        ...EMPTY_PLAN,
        updates: created.map((bill) => ({
          billId: bill.id,
          values: { decidedOn: "2026-03-12", result: "passed" as const },
        })),
      },
      PAGE
    );
    const updated = await testDb.db.select().from(bills);
    expect(updated.every((bill) => bill.result === "passed")).toBe(true);
  });

  it("候補を作り、置き換え、消す。判断待ちの候補は1つの議案に1つまで", async () => {
    const [first, second] = await findBillsForImport(testDb.db, [sessionId]);
    const changes = [
      { field: "title" as const, from: first.title, to: "新しい件名" },
    ];
    await applyBillImportPlan(
      testDb.db,
      {
        ...EMPTY_PLAN,
        candidateCreates: [
          { billId: first.id, changes },
          { billId: second.id, changes },
        ],
      },
      PAGE
    );
    const created = await findChangeCandidatesForImport(testDb.db, [sessionId]);
    expect(created).toHaveLength(2);

    const replaced = [{ ...changes[0], to: "さらに新しい件名" }];
    await applyBillImportPlan(
      testDb.db,
      {
        ...EMPTY_PLAN,
        candidateUpdates: [{ candidateId: created[0].id, changes: replaced }],
        candidateDeletes: [created[1].id],
      },
      PAGE
    );
    expect(await findChangeCandidatesForImport(testDb.db, [sessionId])).toEqual(
      [
        {
          id: created[0].id,
          billId: first.id,
          status: "pending",
          changes: replaced,
        },
      ]
    );

    const duplicate = applyBillImportPlan(
      testDb.db,
      { ...EMPTY_PLAN, candidateCreates: [{ billId: first.id, changes }] },
      PAGE
    );
    await expect(duplicate).rejects.toThrow();
  });

  it("採決の日のように候補が多くても、D1 の値の数の上限を超えないよう分けて作る", async () => {
    const all = await findBillsForImport(testDb.db, [sessionId]);
    const before = await findChangeCandidatesForImport(testDb.db, [sessionId]);
    const withCandidate = new Set(before.map((candidate) => candidate.billId));
    const targets = all
      .filter((bill) => !withCandidate.has(bill.id))
      .slice(0, 40);
    expect(targets).toHaveLength(40);

    await applyBillImportPlan(
      testDb.db,
      {
        ...EMPTY_PLAN,
        candidateCreates: targets.map((bill) => ({
          billId: bill.id,
          changes: [
            { field: "result" as const, from: bill.result, to: "rejected" },
          ],
        })),
      },
      PAGE
    );

    const after = await findChangeCandidatesForImport(testDb.db, [sessionId]);
    expect(after).toHaveLength(before.length + 40);
  });
});
