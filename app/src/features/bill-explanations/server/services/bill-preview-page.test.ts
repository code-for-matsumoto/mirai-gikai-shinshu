import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createBill } from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { generatePreviewToken } from "../preview-token.ts";
import {
  deletePreviewToken,
  publishExplanation,
  replacePreviewToken,
  saveExplanationDraft,
} from "../repositories/bill-explanation-repository.ts";
import { loadBillPreviewPage } from "./bill-preview-page.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const TODAY = "2026-12-10";

describe("loadBillPreviewPage", () => {
  let testDb: TestDb;
  let billId: number;
  const token = generatePreviewToken();

  beforeAll(async () => {
    testDb = await createTestDb();
    const session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
    // 議案も下書きのまま。
    const bill = await createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number: 3,
      title: "テスト用の条例案",
      kind: "ordinance",
      submitter: "governor",
      sourceUrl: SOURCE,
    });
    billId = bill.id;
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("トークンがなければ、ないものとして扱う", async () => {
    expect(await loadBillPreviewPage(testDb.db, token, TODAY)).toBeNull();
    expect(await loadBillPreviewPage(testDb.db, "short", TODAY)).toBeNull();
  });

  it("下書きの議案と、解説の書きかけの版を出す", async () => {
    await replacePreviewToken(testDb.db, billId, token);
    const version = (headline: string) => ({
      headline,
      summary: "要約。",
      body: "## 見出し\n\n本文。",
      origin: "ai_draft" as const,
      sources: [],
    });
    const saved = await saveExplanationDraft(
      testDb.db,
      billId,
      "standard",
      version("公開した版")
    );
    await publishExplanation(testDb.db, {
      billId,
      level: "standard",
      checkedRevision: saved.revision,
      actor: { id: "admin", name: "管理者" },
    });
    await saveExplanationDraft(
      testDb.db,
      billId,
      "standard",
      version("直した版")
    );

    const page = await loadBillPreviewPage(testDb.db, token, TODAY);
    expect(page?.bill.title).toBe("テスト用の条例案");
    expect(page?.explanations?.standard).toMatchObject({
      headline: "直した版",
      publishedOn: null,
    });
    expect(page?.explanations?.detailed).toBeNull();
    expect(page?.preview).toEqual({
      billPublished: false,
      explanations: {
        standard: { publishStatus: "published", hasUnpublishedChanges: true },
        detailed: null,
      },
    });
  });

  it("トークンを消すと、見られなくなる", async () => {
    await deletePreviewToken(testDb.db, billId);
    expect(await loadBillPreviewPage(testDb.db, token, TODAY)).toBeNull();
  });
});
