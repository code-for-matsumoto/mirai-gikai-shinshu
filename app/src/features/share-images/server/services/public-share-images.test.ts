import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  loadBillShareImageCard,
  loadSessionShareImageCard,
  loadThemeShareImageCard,
} from "./public-share-images.ts";

const SITE = "https://www.pref.nagano.lg.jp/gikai";
const TODAY = "2026-12-10";
const DRAFT_TITLE = "下書きの議案の件名（公開前）";

describe("共有用の画像の中身", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
    const { db } = testDb;
    // 11月: 公開した議案と、下書きの議案がある。
    const november = await createAssemblySession(db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sessionNumber: 445,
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
      title: DRAFT_TITLE,
      kind: "ordinance",
      submitter: "governor",
      introducedOn: "2026-11-26",
      sourceUrl: `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`,
    });
    // 9月: 議案はすべて下書き。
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
      title: DRAFT_TITLE,
      kind: "budget",
      submitter: "governor",
      introducedOn: "2026-09-24",
      sourceUrl: `${SITE}/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html`,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  describe("loadBillShareImageCard", () => {
    it("公開した議案は、会期名・番号・件名を返す", async () => {
      expect(
        await loadBillShareImageCard(
          testDb.db,
          "2026-11-regular",
          "governor-1",
          TODAY
        )
      ).toEqual({
        eyebrow: "令和8年11月定例会 第1号",
        title: "令和８年度長野県一般会計補正予算（第３号）案",
      });
    });

    it("下書きの議案は null（画像も 404 にし、件名を出さない）", async () => {
      expect(
        await loadBillShareImageCard(
          testDb.db,
          "2026-11-regular",
          "governor-7",
          TODAY
        )
      ).toBeNull();
    });

    it("ない議案・読めない slug は null", async () => {
      for (const [sessionSlug, billSlug] of [
        ["2026-11-regular", "governor-999"],
        ["2026-11-regular", "unknown-1"],
        ["2026-12-regular", "governor-1"],
        ["not-a-session", "governor-1"],
      ]) {
        expect(
          await loadBillShareImageCard(testDb.db, sessionSlug, billSlug, TODAY)
        ).toBeNull();
      }
    });
  });

  describe("loadSessionShareImageCard", () => {
    it("公開した議案がある会期は、会期名を返す", async () => {
      expect(
        await loadSessionShareImageCard(testDb.db, "2026-11-regular", TODAY)
      ).toEqual({
        eyebrow: "長野県議会 第445回",
        title: "令和8年11月定例会の議案",
      });
    });

    it("議案がすべて下書きの会期・ない会期は null", async () => {
      expect(
        await loadSessionShareImageCard(testDb.db, "2026-09-regular", TODAY)
      ).toBeNull();
      expect(
        await loadSessionShareImageCard(testDb.db, "2026-12-regular", TODAY)
      ).toBeNull();
    });
  });

  describe("loadThemeShareImageCard", () => {
    it("あるテーマは、テーマの名前を返す", async () => {
      expect(await loadThemeShareImageCard(testDb.db, "childcare")).toEqual({
        eyebrow: "長野県議会 テーマから探す",
        title: "子育てに関わる議案",
      });
    });

    it("ないテーマは null", async () => {
      expect(
        await loadThemeShareImageCard(testDb.db, "no-such-theme")
      ).toBeNull();
    });
  });
});
