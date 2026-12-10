import { billChangeCandidates, bills } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyChangeCandidates } from "#src/features/assembly-site/server/repositories/change-candidate-repository.ts";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  publishExplanation,
  saveExplanationDraft,
  unpublishExplanation,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import type { ExplanationLevel } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import {
  type Bill,
  createBill,
  publishBills,
  updateBillForAdmin,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import type { BillEditValues } from "#src/features/bills/shared/utils/bill-edit-form.ts";
import { addCorrection } from "#src/features/corrections/server/repositories/correction-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { parseXml } from "#src/test-utils/parse-xml.ts";
import { renderSiteFeed } from "../../shared/utils/site-feed.ts";
import { loadRecentUpdates, loadSiteUpdates } from "./site-updates.ts";

// 更新情報（フィードとトップの「最近の更新」）を、実物の D1 で確かめる。
// 公開している議案・解説だけが出て、下書き・非公開に戻したものが出ないこと。

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const ACTOR = { id: "admin", name: "管理者" };

describe("loadSiteUpdates", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let published: Bill;
  let draft: Bill;

  async function addBill(number: number, title: string): Promise<Bill> {
    return createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number,
      title,
      kind: "ordinance",
      submitter: "governor",
      introducedOn: "2026-11-26",
      sourceUrl: SOURCE,
    });
  }

  async function writeAndPublish(
    billId: number,
    level: ExplanationLevel,
    headline: string
  ): Promise<void> {
    const saved = await saveExplanationDraft(testDb.db, billId, level, {
      headline,
      summary: `${headline}の要約`,
      body: `${headline}の本文`,
      origin: "human",
      sources: [],
    });
    const outcome = await publishExplanation(testDb.db, {
      billId,
      level,
      checkedRevision: saved.revision,
      actor: ACTOR,
    });
    expect(outcome.kind).not.toBe("stale");
  }

  function editValues(
    bill: Bill,
    overrides: Partial<BillEditValues>
  ): BillEditValues {
    return {
      title: bill.title,
      kind: bill.kind,
      kindSetManually: bill.kindSetManually,
      submittingCommittee: bill.submittingCommittee,
      introducedOn: bill.introducedOn,
      decidedOn: bill.decidedOn,
      result: bill.result,
      sourceUrl: bill.sourceUrl,
      ...overrides,
    };
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
    published = await addBill(1, "公開した条例案 & <改正>");
    draft = await addBill(2, "下書きの条例案");
    const second = await addBill(3, "公開した2つ目の条例案");
    await publishBills(testDb.db, [published.id, second.id]);

    // 公開した議案の「ふつう」は公開し、そのあと書きかけを保存だけする。
    await writeAndPublish(published.id, "standard", "公開した解説");
    await saveExplanationDraft(testDb.db, published.id, "standard", {
      headline: "まだ確かめていない書きかけ",
      summary: "まだ確かめていない要約",
      body: "本文",
      origin: "human",
      sources: [],
    });
    // 「くわしく」は公開してから非公開に戻す。
    await writeAndPublish(published.id, "detailed", "非公開に戻した解説");
    await unpublishExplanation(testDb.db, {
      billId: published.id,
      level: "detailed",
      actor: ACTOR,
    });
    // 下書きの議案の解説は、解説だけ公開しても出さない。
    await writeAndPublish(draft.id, "standard", "下書きの議案の解説");

    // 議決結果。公開した議案は管理画面で入れ、下書きの議案は取り込みで入った扱い。
    await updateBillForAdmin(
      testDb.db,
      published.id,
      editValues(published, { decidedOn: "2026-12-11", result: "passed_as_is" })
    );
    await testDb.db
      .update(bills)
      .set({ decidedOn: "2026-12-11", result: "rejected" })
      .where(eq(bills.id, draft.id));

    await addCorrection(testDb.db, {
      correctedOn: "2026-12-10",
      billId: published.id,
      pagePath: "/sessions/2026-11-regular/bills/governor-1",
      pageTitle: "公開した条例案",
      summary: "上程日を直しました。",
      reason: "資料で確かめたため。",
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開した解説・議案の公開・議決結果・訂正を返す", async () => {
    const updates = await loadSiteUpdates(testDb.db, 30);
    expect(updates.map((update) => update.title).sort()).toEqual(
      [
        "解説（ふつう）を公開：公開した条例案 & <改正>",
        "令和8年11月定例会の議案 2件を公開",
        "令和8年11月定例会 12月11日の議決結果（1件）",
        "訂正：公開した条例案",
      ].sort()
    );
  });

  it("下書きの議案・非公開に戻した解説・確かめていない書きかけは出さない", async () => {
    const xml = renderSiteFeed(
      await loadSiteUpdates(testDb.db, 30),
      "https://example.org"
    );
    for (const text of [
      "下書きの条例案",
      "下書きの議案の解説",
      "非公開に戻した解説",
      "まだ確かめていない",
      "否決",
    ]) {
      expect(xml).not.toContain(text);
    }
    // いま公開している版の見出しと要約は出る。
    expect(xml).toContain("公開した解説の要約");
    // XML として読み直せる。
    expect(parseXml(xml).name).toBe("feed");
  });

  it("議決結果は、公開している議案だけを数える", async () => {
    const results = (await loadSiteUpdates(testDb.db, 30)).find(
      (update) => update.kind === "bill_results"
    );
    expect(results?.summary).toBe(
      "12月11日に議決された議案 1件の結果を載せました。原案可決 1件。"
    );
  });

  it("limit 件までを、新しい順に返す", async () => {
    const updates = await loadSiteUpdates(testDb.db, 2);
    expect(updates).toHaveLength(2);
    expect(updates[0].updatedAt >= updates[1].updatedAt).toBe(true);
  });

  it("トップの「最近の更新」は、同じ読み出しから日本時間の日付をつけて返す", async () => {
    const recent = await loadRecentUpdates(testDb.db, 5);
    expect(recent).toHaveLength(4);
    for (const item of recent) {
      expect(item.updatedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});

describe("議案の公開した日時と、議決結果を書いた日時", () => {
  let testDb: TestDb;
  let session: AssemblySession;

  beforeAll(async () => {
    testDb = await createTestDb();
    session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sourceUrl: SOURCE,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function newBill(number: number): Promise<Bill> {
    return createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number,
      title: `条例案${number}`,
      kind: "ordinance",
      submitter: "governor",
      introducedOn: "2026-09-24",
      sourceUrl: SOURCE,
    });
  }

  async function row(billId: number) {
    const [found] = await testDb.db
      .select()
      .from(bills)
      .where(eq(bills.id, billId));
    return found;
  }

  it("下書きのあいだは空。公開すると入り、もう一度公開しても変えず、非公開に戻すと空にする", async () => {
    const bill = await newBill(1);
    expect((await row(bill.id)).publishedAt).toBeNull();

    await updateBillPublishStatus(testDb.db, bill.id, "published");
    expect((await row(bill.id)).publishedAt).toMatch(/Z$/);

    await testDb.db
      .update(bills)
      .set({ publishedAt: "2026-09-01T00:00:00Z" })
      .where(eq(bills.id, bill.id));
    await updateBillPublishStatus(testDb.db, bill.id, "published");
    expect((await row(bill.id)).publishedAt).toBe("2026-09-01T00:00:00Z");

    await updateBillPublishStatus(testDb.db, bill.id, "draft");
    expect((await row(bill.id)).publishedAt).toBeNull();
  });

  it("管理画面の保存は、議決日か議決の結果が変わったときだけ日時を残す", async () => {
    const bill = await newBill(2);
    const values = (overrides: Partial<BillEditValues>): BillEditValues => ({
      title: bill.title,
      kind: bill.kind,
      kindSetManually: false,
      submittingCommittee: null,
      introducedOn: bill.introducedOn,
      decidedOn: null,
      result: null,
      sourceUrl: bill.sourceUrl,
      ...overrides,
    });
    await updateBillForAdmin(
      testDb.db,
      bill.id,
      values({ title: "直した件名" })
    );
    expect((await row(bill.id)).resultUpdatedAt).toBeNull();

    const decided = { decidedOn: "2026-10-14", result: "passed" } as const;
    await updateBillForAdmin(testDb.db, bill.id, values(decided));
    expect((await row(bill.id)).resultUpdatedAt).toMatch(/Z$/);

    await testDb.db
      .update(bills)
      .set({ resultUpdatedAt: "2026-10-01T00:00:00Z" })
      .where(eq(bills.id, bill.id));
    await updateBillForAdmin(
      testDb.db,
      bill.id,
      values({ ...decided, title: "もう一度直した件名" })
    );
    expect((await row(bill.id)).resultUpdatedAt).toBe("2026-10-01T00:00:00Z");

    await updateBillForAdmin(
      testDb.db,
      bill.id,
      values({ ...decided, result: "rejected" })
    );
    expect((await row(bill.id)).resultUpdatedAt).not.toBe(
      "2026-10-01T00:00:00Z"
    );
  });

  it("変更の候補の反映は、議決を変えるときだけ日時を残す", async () => {
    const decidedBill = await newBill(3);
    const titledBill = await newBill(4);
    await publishBills(testDb.db, [decidedBill.id, titledBill.id]);
    const inserted = await testDb.db
      .insert(billChangeCandidates)
      .values([
        {
          billId: decidedBill.id,
          changes: [
            { field: "decidedOn", from: null, to: "2026-10-14" },
            { field: "result", from: null, to: "passed_as_is" },
          ],
          sourceUrl: SOURCE,
        },
        {
          billId: titledBill.id,
          changes: [{ field: "title", from: "条例案4", to: "条例案4（改）" }],
          sourceUrl: SOURCE,
        },
      ])
      .returning({ id: billChangeCandidates.id });
    const result = await applyChangeCandidates(
      testDb.db,
      inserted.map((item) => item.id)
    );
    expect(result.applied).toBe(2);
    expect((await row(decidedBill.id)).resultUpdatedAt).toMatch(/Z$/);
    expect((await row(titledBill.id)).resultUpdatedAt).toBeNull();
  });
});
