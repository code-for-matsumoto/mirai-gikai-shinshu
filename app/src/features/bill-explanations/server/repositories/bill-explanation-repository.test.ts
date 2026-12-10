import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAssemblySession } from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  type Bill,
  createBill,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  deletePreviewToken,
  type ExplanationVersion,
  findBillIdByPreviewToken,
  findExplanationForAdmin,
  findExplanationsForAdmin,
  findPreviewToken,
  findPublishedExplanations,
  findPublishEventsForAdmin,
  publishExplanation,
  replacePreviewToken,
  saveExplanationDraft,
  unpublishExplanation,
} from "./bill-explanation-repository.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const ACTOR = { id: "admin-1", name: "確かめる人" };

function version(headline: string): ExplanationVersion {
  return {
    headline,
    summary: `${headline}の要約。`,
    body: `## ${headline}\n\n本文です。`,
    origin: "ai_draft",
    sources: [
      {
        title: "議案",
        publisher: "長野県議会事務局",
        url: "https://example.com/a.pdf",
        pageUrl: "https://example.com/a.html",
        checkedOn: "2026-12-01",
      },
    ],
  };
}

describe("bill-explanation-repository", () => {
  let testDb: TestDb;
  let billNumber = 0;

  async function addBill(): Promise<Bill> {
    billNumber += 1;
    return createBill(testDb.db, {
      sessionId: 1,
      numberSeries: "governor",
      number: billNumber,
      title: `テスト用の議案${billNumber}`,
      submitter: "governor",
      sourceUrl: SOURCE,
    });
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("書きかけの版を保存しても、公開ページ用の読み出しには出ない", async () => {
    const bill = await addBill();
    await saveExplanationDraft(
      testDb.db,
      bill.id,
      "standard",
      version("下書き")
    );

    expect(await findPublishedExplanations(testDb.db, bill.id)).toEqual([]);
    const [row] = await findExplanationsForAdmin(testDb.db, bill.id);
    expect(row).toMatchObject({
      level: "standard",
      headline: "下書き",
      publishStatus: "draft",
      revision: 1,
      publishedHeadline: null,
    });
  });

  it("保存するたびに版数が増え、同じ議案・詳しさの解説は1つのまま", async () => {
    const bill = await addBill();
    await saveExplanationDraft(testDb.db, bill.id, "standard", version("一"));
    const second = await saveExplanationDraft(
      testDb.db,
      bill.id,
      "standard",
      version("二")
    );
    expect(second.revision).toBe(2);
    expect(second.headline).toBe("二");
    expect(await findExplanationsForAdmin(testDb.db, bill.id)).toHaveLength(1);
  });

  it("公開すると公開した版が出て、履歴に残る。保存しただけの直しは公開ページに出ない", async () => {
    const bill = await addBill();
    const saved = await saveExplanationDraft(
      testDb.db,
      bill.id,
      "standard",
      version("公開する版")
    );

    expect(
      await publishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        checkedRevision: saved.revision,
        actor: ACTOR,
      })
    ).toEqual({ kind: "published" });
    const [published] = await findPublishedExplanations(testDb.db, bill.id);
    expect(published).toMatchObject({
      level: "standard",
      headline: "公開する版",
      origin: "ai_draft",
      sources: version("x").sources,
    });
    expect(published.firstPublishedAt).toMatch(/^\d{4}-\d\d-\d\dT/);

    // 保存しただけでは、公開ページは変わらない。
    const edited = await saveExplanationDraft(
      testDb.db,
      bill.id,
      "standard",
      version("直した版")
    );
    expect(
      (await findPublishedExplanations(testDb.db, bill.id))[0].headline
    ).toBe("公開する版");

    // 公開（更新）すると、直した版が出る。
    expect(
      await publishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        checkedRevision: edited.revision,
        actor: ACTOR,
      })
    ).toEqual({ kind: "updated" });
    expect(
      (await findPublishedExplanations(testDb.db, bill.id))[0].headline
    ).toBe("直した版");

    const events = await findPublishEventsForAdmin(testDb.db, bill.id);
    expect(events.map((event) => event.action)).toEqual([
      "updated",
      "published",
    ]);
    expect(events[0]).toMatchObject({
      level: "standard",
      actorName: "確かめる人",
    });
  });

  it("確かめた版のあとにほかの人が保存していたら、公開しない", async () => {
    const bill = await addBill();
    const checked = await saveExplanationDraft(
      testDb.db,
      bill.id,
      "detailed",
      version("確かめた版")
    );
    await saveExplanationDraft(
      testDb.db,
      bill.id,
      "detailed",
      version("後の版")
    );

    expect(
      await publishExplanation(testDb.db, {
        billId: bill.id,
        level: "detailed",
        checkedRevision: checked.revision,
        actor: ACTOR,
      })
    ).toEqual({ kind: "stale" });
    expect(await findPublishedExplanations(testDb.db, bill.id)).toEqual([]);
    expect(await findPublishEventsForAdmin(testDb.db, bill.id)).toEqual([]);
  });

  it("ない解説は公開できない", async () => {
    const bill = await addBill();
    expect(
      await publishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        checkedRevision: 1,
        actor: ACTOR,
      })
    ).toEqual({ kind: "not_found" });
  });

  it("非公開に戻すと公開ページ用の読み出しから外れ、書きかけの版と公開日は残る", async () => {
    const bill = await addBill();
    const saved = await saveExplanationDraft(
      testDb.db,
      bill.id,
      "standard",
      version("戻す版")
    );
    await publishExplanation(testDb.db, {
      billId: bill.id,
      level: "standard",
      checkedRevision: saved.revision,
      actor: ACTOR,
    });

    expect(
      await unpublishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        actor: ACTOR,
      })
    ).toBe(true);
    expect(await findPublishedExplanations(testDb.db, bill.id)).toEqual([]);
    const row = await findExplanationForAdmin(testDb.db, bill.id, "standard");
    expect(row).toMatchObject({
      publishStatus: "draft",
      headline: "戻す版",
      publishedHeadline: null,
    });
    expect(row?.firstPublishedAt).not.toBeNull();

    // 2回目は何もしない（履歴も足さない）。
    expect(
      await unpublishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        actor: ACTOR,
      })
    ).toBe(false);
    expect(
      (await findPublishEventsForAdmin(testDb.db, bill.id)).map((e) => e.action)
    ).toEqual(["unpublished", "published"]);
  });

  it("ほかの議案の解説は返さない", async () => {
    const bill = await addBill();
    const other = await addBill();
    const saved = await saveExplanationDraft(
      testDb.db,
      other.id,
      "standard",
      version("ほかの議案")
    );
    await publishExplanation(testDb.db, {
      billId: other.id,
      level: "standard",
      checkedRevision: saved.revision,
      actor: ACTOR,
    });
    expect(await findPublishedExplanations(testDb.db, bill.id)).toEqual([]);
    expect(await findPublishEventsForAdmin(testDb.db, bill.id)).toEqual([]);
  });

  it("プレビュー用のトークンを作り直すと、前のトークンでは引けない。消すと引けない", async () => {
    const bill = await addBill();
    const first = "a".repeat(43);
    const second = "b".repeat(43);
    await replacePreviewToken(testDb.db, bill.id, first);
    expect(await findPreviewToken(testDb.db, bill.id)).toBe(first);
    expect(await findBillIdByPreviewToken(testDb.db, first)).toBe(bill.id);

    await replacePreviewToken(testDb.db, bill.id, second);
    expect(await findBillIdByPreviewToken(testDb.db, first)).toBeNull();
    expect(await findBillIdByPreviewToken(testDb.db, second)).toBe(bill.id);

    await deletePreviewToken(testDb.db, bill.id);
    expect(await findPreviewToken(testDb.db, bill.id)).toBeNull();
    expect(await findBillIdByPreviewToken(testDb.db, second)).toBeNull();
  });

  it("短いトークンは DB が受け付けない", async () => {
    const bill = await addBill();
    await expect(
      replacePreviewToken(testDb.db, bill.id, "short")
    ).rejects.toThrow();
  });
});
