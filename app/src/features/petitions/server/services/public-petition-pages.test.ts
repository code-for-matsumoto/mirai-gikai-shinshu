import { fetchRecords, petitions } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { loadSessionPage } from "#src/features/bills/server/services/public-bill-pages.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  loadPetitionListPage,
  loadPetitionPage,
} from "./public-petition-pages.ts";

const SESSION_SOURCE = "https://www.pref.nagano.lg.jp/gikai/r0811.html";
const PAGE_0811 = "https://www.pref.nagano.lg.jp/gikai/seig0811.html";
const PAGE_0809 = "https://www.pref.nagano.lg.jp/gikai/seig0809.html";
const NO_FILTER = { kind: null, result: null };

describe("請願・陳情の公開ページのデータ", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
    const november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SESSION_SOURCE,
    });
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sourceUrl: SESSION_SOURCE,
    });
    await testDb.db.insert(petitions).values([
      {
        sessionId: november.id,
        kind: "chinjo",
        number: 806,
        title: "見本の村道の整備について",
        committeeName: "見本委員会",
        sourceUrl: PAGE_0811,
        publishStatus: "published",
      },
      {
        sessionId: november.id,
        kind: "seigan",
        number: 19,
        title: "見本の請願について",
        result: "adopted",
        decidedOn: "2026-12-11",
        sourceUrl: PAGE_0809,
        publishStatus: "published",
      },
      {
        sessionId: november.id,
        kind: "chinjo",
        number: 807,
        title: "下書きの陳情",
        sourceUrl: PAGE_0811,
      },
    ]);
    await testDb.db.insert(fetchRecords).values([
      {
        url: PAGE_0811,
        pageKind: "petition_list",
        fetchedAt: "2026-12-09T22:00:00Z",
        httpStatus: 200,
        contentHash: "a",
        changed: true,
        outcome: "succeeded",
      },
    ]);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("一覧は、公開したものだけを請願 → 陳情の順に返し、出典と最終確認日を付ける", async () => {
    const page = await loadPetitionListPage(testDb.db, "2026-11-regular");
    expect(page).toEqual({
      session: { slug: "2026-11-regular", name: "令和8年11月定例会" },
      petitions: [
        {
          slug: "sei-19",
          kind: "seigan",
          numberLabel: "請第19号",
          title: "見本の請願について",
          committeeName: null,
          result: "adopted",
          decidedOn: "2026-12-11",
        },
        {
          slug: "chin-806",
          kind: "chinjo",
          numberLabel: "陳第806号",
          title: "見本の村道の整備について",
          committeeName: "見本委員会",
          result: null,
          decidedOn: null,
        },
      ],
      // 日本時間で日付を出す。まだ読めていないページは、最終確認日がない。
      sources: [
        { url: PAGE_0809, lastConfirmedOn: null },
        { url: PAGE_0811, lastConfirmedOn: "2026-12-10" },
      ],
    });
  });

  it("公開したものがない会期・ない会期の一覧は、ないものとして扱う", async () => {
    expect(await loadPetitionListPage(testDb.db, "2026-09-regular")).toBeNull();
    expect(await loadPetitionListPage(testDb.db, "2027-02-regular")).toBeNull();
    expect(await loadPetitionListPage(testDb.db, "x")).toBeNull();
  });

  it("1件のページは、公開したものだけを返す", async () => {
    const page = await loadPetitionPage(
      testDb.db,
      "2026-11-regular",
      "chin-806"
    );
    expect(page).toMatchObject({
      session: { slug: "2026-11-regular" },
      petition: { numberLabel: "陳第806号", committeeName: "見本委員会" },
      source: { url: PAGE_0811, lastConfirmedOn: "2026-12-10" },
    });
    expect(page?.petition.updatedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // 下書き・区分違い・ない番号・読めない識別子
    for (const slug of ["chin-807", "sei-806", "chin-1", "governor-1"]) {
      expect(
        await loadPetitionPage(testDb.db, "2026-11-regular", slug)
      ).toBeNull();
    }
  });

  it("公開した議案がなくても、公開した請願・陳情があれば会期のページを出す", async () => {
    const page = await loadSessionPage(
      testDb.db,
      "2026-11-regular",
      NO_FILTER,
      "2026-12-10"
    );
    expect(page?.session.billCount).toBe(0);
    expect(page?.petitionCount).toBe(2);
    expect(
      await loadSessionPage(
        testDb.db,
        "2026-09-regular",
        NO_FILTER,
        "2026-12-10"
      )
    ).toBeNull();
  });
});
