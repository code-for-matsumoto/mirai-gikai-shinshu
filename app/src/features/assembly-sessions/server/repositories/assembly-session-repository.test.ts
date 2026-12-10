import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { formatAssemblySessionName } from "../../shared/utils/format-assembly-session-name.ts";
import {
  createAssemblySession,
  findAssemblySessionById,
  findAssemblySessionByTerm,
  findAssemblySessions,
  type NewAssemblySession,
} from "./assembly-session-repository.ts";

/** D1 が、指定した制約の違反で書き込みを断ることを確かめる。 */
async function expectConstraintError(
  promise: Promise<unknown>,
  message: string
): Promise<void> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason
  );
  expect(error).toBeInstanceOf(Error);
  expect(String((error as Error).cause)).toContain(message);
}

const SESSION_PAGE =
  "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku";

const R8_SEPTEMBER: NewAssemblySession = {
  kind: "regular",
  year: 2026,
  month: 9,
  sessionNumber: 445,
  openedOn: "2026-09-24",
  closedOn: "2026-10-14",
  sourceUrl: `${SESSION_PAGE}/r809/index.html`,
};

const R8_NOVEMBER: NewAssemblySession = {
  kind: "regular",
  year: 2026,
  month: 11,
  // 回次は会議録が出るまで分からない。
  sessionNumber: null,
  openedOn: "2026-11-26",
  closedOn: "2026-12-11",
  sourceUrl: `${SESSION_PAGE}/r811/index.html`,
};

const R8_JANUARY_EXTRAORDINARY: NewAssemblySession = {
  kind: "extraordinary",
  year: 2026,
  month: 1,
  sourceUrl: `${SESSION_PAGE}/r801-ringi/index.html`,
};

describe("assembly-session-repository", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("会期がなければ空の配列を返す", async () => {
    expect(await findAssemblySessions(testDb.db)).toEqual([]);
  });

  it("作った会期を、新しい順に返す", async () => {
    await createAssemblySession(testDb.db, R8_SEPTEMBER);
    await createAssemblySession(testDb.db, R8_JANUARY_EXTRAORDINARY);
    await createAssemblySession(testDb.db, R8_NOVEMBER);

    const sessions = await findAssemblySessions(testDb.db);

    expect(sessions.map(formatAssemblySessionName)).toEqual([
      "令和8年11月定例会",
      "令和8年9月定例会",
      "令和8年1月臨時会",
    ]);
  });

  it("日付は YYYY-MM-DD の文字列のまま返し、分からない値は null にする", async () => {
    const session = await findAssemblySessionByTerm(testDb.db, {
      kind: "extraordinary",
      year: 2026,
      month: 1,
    });

    expect(session).toMatchObject({
      sessionNumber: null,
      openedOn: null,
      closedOn: null,
    });

    const november = await findAssemblySessionByTerm(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
    });
    expect(november).toMatchObject({
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
    });
  });

  it("id と、種別・年・月で探せる。なければ null", async () => {
    const september = await findAssemblySessionByTerm(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
    });
    if (!september) throw new Error("見つからない");

    expect(await findAssemblySessionById(testDb.db, september.id)).toEqual(
      september
    );
    expect(september.sessionNumber).toBe(445);
    expect(await findAssemblySessionById(testDb.db, 99999)).toBeNull();
    expect(
      await findAssemblySessionByTerm(testDb.db, {
        kind: "extraordinary",
        year: 2026,
        month: 9,
      })
    ).toBeNull();
  });

  it("同じ種別・年・月の会期は、2つ作れない", async () => {
    await expectConstraintError(
      createAssemblySession(testDb.db, R8_NOVEMBER),
      "UNIQUE constraint failed: assembly_sessions.kind"
    );
  });

  it("同じ回次の会期は、2つ作れない", async () => {
    await expectConstraintError(
      createAssemblySession(testDb.db, {
        ...R8_SEPTEMBER,
        month: 6,
        sessionNumber: 445,
      }),
      "UNIQUE constraint failed: assembly_sessions.session_number"
    );
  });

  it.each([
    ["暦にない開会日", { openedOn: "2026-02-30" }, "opened_on_check"],
    ["形の違う開会日", { openedOn: "2026/6/18" }, "opened_on_check"],
    [
      "開会日より前の閉会日",
      { openedOn: "2026-06-18", closedOn: "2026-06-17" },
      "period_check",
    ],
    ["13月", { month: 13 }, "month_check"],
    ["0以下の回次", { sessionNumber: 0 }, "session_number_check"],
    ["定義にない種別", { kind: "special" as "regular" }, "kind_check"],
  ])("%sは、CHECK 制約で弾く", async (_, override, constraint) => {
    await expectConstraintError(
      createAssemblySession(testDb.db, {
        kind: "regular",
        year: 2026,
        month: 6,
        sourceUrl: `${SESSION_PAGE}/r806/index.html`,
        ...override,
      }),
      `CHECK constraint failed: assembly_sessions_${constraint}`
    );
  });
});
