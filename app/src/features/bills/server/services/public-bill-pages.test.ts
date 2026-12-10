import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  createBill,
  updateBillPublishStatus,
} from "../repositories/bill-repository.ts";
import {
  loadBillPage,
  loadHomePage,
  loadSessionList,
  loadSessionPage,
} from "./public-bill-pages.ts";

const SITE = "https://www.pref.nagano.lg.jp/gikai";
const TODAY = "2026-12-10";
const NO_FILTER = { kind: null, result: null };

describe("公開ページのデータ", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
    const { db } = testDb;
    // 11月: 公開した議案と、下書きの議案がある。
    const november = await createAssemblySession(db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: `${SITE}/chosa/teireikai/houkoku/r811/index.html`,
    });
    const published = await createBill(db, {
      sessionId: november.id,
      numberSeries: "governor",
      number: 1,
      title: "令和８年度長野県一般会計補正予算（第３号）案",
      kind: "budget",
      submitter: "governor",
      introducedOn: "2026-11-26",
      sourceUrl: `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`,
    });
    await updateBillPublishStatus(db, published.id, "published");
    await createBill(db, {
      sessionId: november.id,
      numberSeries: "governor",
      number: 7,
      title: "一般職の職員の給与に関する条例の一部を改正する条例案",
      kind: "ordinance",
      submitter: "governor",
      introducedOn: "2026-11-26",
      sourceUrl: `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`,
    });
    // 9月: 取り込んだだけで、議案はすべて下書き。
    const september = await createAssemblySession(db, {
      kind: "regular",
      year: 2026,
      month: 9,
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
      sourceUrl: `${SITE}/chosa/teireikai/houkoku/r809/index.html`,
    });
    await createBill(db, {
      sessionId: september.id,
      numberSeries: "governor",
      number: 1,
      title: "令和８年度長野県一般会計補正予算（第２号）案",
      kind: "budget",
      submitter: "governor",
      introducedOn: "2026-09-24",
      sourceUrl: `${SITE}/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html`,
    });
    // 令和9年2月: 一覧に現れただけで、日程も議案もない。
    await createAssemblySession(db, {
      kind: "regular",
      year: 2027,
      month: 2,
      sourceUrl: `${SITE}/chosa/teireikai/houkoku/r902.html`,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("トップと会期の一覧には、公開した議案のある会期だけを出す", async () => {
    const home = await loadHomePage(testDb.db, TODAY);
    expect(home.sessions.map((session) => session.slug)).toEqual([
      "2026-11-regular",
    ]);
    expect(home.featured?.session.slug).toBe("2026-11-regular");
    expect(home.featured?.session.billCount).toBe(1);

    const sessions = await loadSessionList(testDb.db, TODAY);
    expect(sessions.map((session) => session.slug)).toEqual([
      "2026-11-regular",
    ]);
  });

  it("会期のページは、公開した議案だけを並べる", async () => {
    const page = await loadSessionPage(
      testDb.db,
      "2026-11-regular",
      NO_FILTER,
      TODAY
    );
    expect(page?.groups.flatMap((group) => group.bills)).toHaveLength(1);
    expect(page?.groups[0]?.bills[0]?.slug).toBe("governor-1");
  });

  it("公開した議案のない会期のページは、ないものとして扱う", async () => {
    expect(
      await loadSessionPage(testDb.db, "2026-09-regular", NO_FILTER, TODAY)
    ).toBeNull();
    expect(
      await loadSessionPage(testDb.db, "2027-02-regular", NO_FILTER, TODAY)
    ).toBeNull();
  });

  it("下書きの議案の詳細は、ないものとして扱う", async () => {
    expect(
      await loadBillPage(testDb.db, "2026-11-regular", "governor-1", TODAY)
    ).not.toBeNull();
    expect(
      await loadBillPage(testDb.db, "2026-11-regular", "governor-7", TODAY)
    ).toBeNull();
    expect(
      await loadBillPage(testDb.db, "2026-09-regular", "governor-1", TODAY)
    ).toBeNull();
  });
});
