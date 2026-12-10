import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createAssemblySession,
  findAssemblySessionById,
  updateAssemblySessionForAdmin,
} from "./assembly-session-repository.ts";

// 管理画面での会期の編集。

const PAGE = "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku";

let testDb: TestDb;
let septemberId: number;
let novemberId: number;

beforeAll(async () => {
  testDb = await createTestDb();
  septemberId = (
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sessionNumber: 445,
      sourceUrl: `${PAGE}/r809/index.html`,
    })
  ).id;
  novemberId = (
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: `${PAGE}/r811/index.html`,
    })
  ).id;
});

afterAll(async () => {
  await testDb.dispose();
});

const NOVEMBER = {
  kind: "regular" as const,
  year: 2026,
  month: 11,
  sessionNumber: 446,
  openedOn: "2026-11-26",
  closedOn: "2026-12-11",
  sourceUrl: `${PAGE}/r811/index.html`,
};

describe("updateAssemblySessionForAdmin", () => {
  it("編集した値で更新する", async () => {
    expect(
      await updateAssemblySessionForAdmin(testDb.db, novemberId, NOVEMBER)
    ).toEqual({ ok: true });
    expect(await findAssemblySessionById(testDb.db, novemberId)).toMatchObject(
      NOVEMBER
    );
  });

  it("ほかの会期と同じ種別・年・月、同じ回次にはしない", async () => {
    expect(
      await updateAssemblySessionForAdmin(testDb.db, novemberId, {
        ...NOVEMBER,
        month: 9,
      })
    ).toEqual({ ok: false, reason: "duplicate_term" });
    expect(
      await updateAssemblySessionForAdmin(testDb.db, novemberId, {
        ...NOVEMBER,
        sessionNumber: 445,
      })
    ).toEqual({ ok: false, reason: "duplicate_number" });
    expect(
      (await findAssemblySessionById(testDb.db, novemberId))?.sessionNumber
    ).toBe(446);
  });

  it("自分と同じ値のままなら更新できる。ない会期は not_found", async () => {
    expect(
      await updateAssemblySessionForAdmin(testDb.db, septemberId, {
        ...NOVEMBER,
        month: 9,
        sessionNumber: 445,
        sourceUrl: `${PAGE}/r809/index.html`,
      })
    ).toEqual({ ok: true });
    expect(
      await updateAssemblySessionForAdmin(testDb.db, 999_999, {
        ...NOVEMBER,
        month: 2,
        sessionNumber: null,
      })
    ).toEqual({ ok: false, reason: "not_found" });
  });
});
