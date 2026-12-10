import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  type Bill,
  createBill,
  findBillPathSources,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  countBillsByThemeForAdmin,
  countPublishedBillsByTheme,
  createTheme,
  deleteTheme,
  findBillIdsByThemeId,
  findPublishedBillsByThemeId,
  findThemeBySlug,
  findThemes,
  findThemesForBill,
  replaceBillThemes,
  type Theme,
  updateTheme,
} from "./theme-repository.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";

describe("theme-repository", () => {
  let testDb: TestDb;
  let november: AssemblySession;
  let september: AssemblySession;
  let published11: Bill;
  let published9: Bill;
  let draft: Bill;
  let childcare: Theme;
  let education: Theme;

  async function addBill(
    session: AssemblySession,
    number: number,
    title: string,
    publish: boolean
  ): Promise<Bill> {
    const bill = await createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number,
      title,
      kind: "ordinance",
      submitter: "governor",
      sourceUrl: SOURCE,
    });
    if (publish) {
      await updateBillPublishStatus(testDb.db, bill.id, "published");
    }
    return bill;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: SOURCE,
    });
    september = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sourceUrl: SOURCE,
    });
    published9 = await addBill(september, 2, "9月の子育ての条例案", true);
    published11 = await addBill(november, 5, "11月の子育ての条例案", true);
    draft = await addBill(november, 1, "下書きの子育ての条例案", false);
    childcare = (await findThemeBySlug(testDb.db, "childcare")) as Theme;
    education = (await findThemeBySlug(testDb.db, "education")) as Theme;
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("最初のテーマは、マイグレーションで入っていて、並び順に返る", async () => {
    const themes = await findThemes(testDb.db);
    expect(themes.map((theme) => theme.slug)).toEqual([
      "childcare",
      "health-welfare",
      "education",
      "transportation",
      "disaster-prevention",
      "industry",
      "environment",
      "tax-finance",
    ]);
    expect(themes.every((theme) => theme.description.length > 0)).toBe(true);
  });

  it("議案のテーマを置き換え、足したものと外したものを返す", async () => {
    const first = await replaceBillThemes(testDb.db, published11.id, [
      childcare.id,
      education.id,
      // ないテーマは無視する。
      99_999,
    ]);
    expect(first.added.map((theme) => theme.slug)).toEqual([
      "childcare",
      "education",
    ]);
    expect(first.removed).toEqual([]);

    const second = await replaceBillThemes(testDb.db, published11.id, [
      childcare.id,
    ]);
    expect(second.added).toEqual([]);
    expect(second.removed.map((theme) => theme.slug)).toEqual(["education"]);
    expect(
      (await findThemesForBill(testDb.db, published11.id)).map(
        (theme) => theme.slug
      )
    ).toEqual(["childcare"]);
  });

  it("テーマのページ用の読み出しは、公開している議案だけを、会期の新しい順に返す", async () => {
    await replaceBillThemes(testDb.db, published9.id, [childcare.id]);
    await replaceBillThemes(testDb.db, draft.id, [childcare.id]);

    const rows = await findPublishedBillsByThemeId(testDb.db, childcare.id);
    expect(rows.map((row) => row.bill.title)).toEqual([
      "11月の子育ての条例案",
      "9月の子育ての条例案",
    ]);

    // 件数も、公開ページ用は公開している議案だけ。管理画面用は下書きも数える。
    expect(
      (await countPublishedBillsByTheme(testDb.db)).get(childcare.id)
    ).toBe(2);
    expect(
      (await countBillsByThemeForAdmin(testDb.db)).get(childcare.id)
    ).toEqual({ total: 3, published: 2 });
  });

  it("キャッシュを消すときの議案のパスに、付いているテーマの slug が入る", async () => {
    const [source] = await findBillPathSources(testDb.db, [published11.id]);
    expect(source.themeSlugs).toEqual(["childcare"]);
  });

  it("名前と slug が重なるテーマは作らない", async () => {
    const result = await createTheme(testDb.db, {
      slug: "childcare",
      name: "子育て",
      description: "",
      sortOrder: 0,
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "同じ名前のテーマがあります",
        slug: "同じ URL のテーマがあります",
      },
    });
  });

  it("テーマを足し、名前・説明・並び順を変える（slug は変えない）", async () => {
    const created = await createTheme(testDb.db, {
      slug: "agriculture",
      name: "農業",
      description: "",
      sortOrder: 90,
    });
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    const updated = await updateTheme(testDb.db, created.theme.id, {
      name: "農業・林業",
      description: "田畑と森に関わる議案です。",
      sortOrder: 5,
    });
    expect(updated).toMatchObject({
      ok: true,
      theme: { slug: "agriculture", name: "農業・林業", sortOrder: 5 },
    });
    expect((await findThemes(testDb.db))[0].slug).toBe("agriculture");

    // ほかのテーマと同じ名前には変えられない。
    expect(
      await updateTheme(testDb.db, created.theme.id, {
        name: "教育",
        description: "",
        sortOrder: 5,
      })
    ).toEqual({ ok: false, errors: { name: "同じ名前のテーマがあります" } });
    // ないテーマは null。
    expect(
      await updateTheme(testDb.db, 99_999, {
        name: "x",
        description: "",
        sortOrder: 0,
      })
    ).toBeNull();
  });

  it("テーマを消すと、議案への付与も消える（議案は残る）", async () => {
    const created = await createTheme(testDb.db, {
      slug: "to-delete",
      name: "消すテーマ",
      description: "",
      sortOrder: 0,
    });
    if (!created.ok) {
      throw new Error("作れなかった");
    }
    await replaceBillThemes(testDb.db, published9.id, [
      childcare.id,
      created.theme.id,
    ]);
    expect(await findBillIdsByThemeId(testDb.db, created.theme.id)).toEqual([
      published9.id,
    ]);

    const deleted = await deleteTheme(testDb.db, created.theme.id);
    expect(deleted?.slug).toBe("to-delete");
    expect(await findThemeBySlug(testDb.db, "to-delete")).toBeNull();
    expect(
      (await findThemesForBill(testDb.db, published9.id)).map(
        (theme) => theme.slug
      )
    ).toEqual(["childcare"]);
    expect(await deleteTheme(testDb.db, created.theme.id)).toBeNull();
  });
});
