import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  publishExplanation,
  saveExplanationDraft,
} from "#src/features/bill-explanations/server/repositories/bill-explanation-repository.ts";
import {
  type Bill,
  createBill,
  updateBillPublishStatus,
} from "#src/features/bills/server/repositories/bill-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { parseSearchQuery } from "../../shared/utils/search-query.ts";
import { searchPublishedBills } from "./bill-search-repository.ts";

// 検索は、公開している議案の件名と、公開している解説の公開した版だけを探す。
// 下書きの議案・書きかけの版の文が当たらないことを、実物の D1 で確かめる。

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/chosa/index.html";
const ACTOR = { id: "admin-1", name: "管理者" };

describe("searchPublishedBills", () => {
  let testDb: TestDb;
  let november: AssemblySession;
  let september: AssemblySession;
  let nextNumber = 1;

  async function addBill(
    session: AssemblySession,
    title: string,
    publish: boolean
  ): Promise<Bill> {
    const bill = await createBill(testDb.db, {
      sessionId: session.id,
      numberSeries: "governor",
      number: nextNumber++,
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

  async function writeExplanation(
    bill: Bill,
    text: { headline: string; summary: string; body: string },
    publish: boolean
  ) {
    const saved = await saveExplanationDraft(testDb.db, bill.id, "standard", {
      ...text,
      origin: "human",
      sources: [],
    });
    if (publish) {
      await publishExplanation(testDb.db, {
        billId: bill.id,
        level: "standard",
        checkedRevision: saved.revision,
        actor: ACTOR,
      });
    }
  }

  async function search(query: string): Promise<string[]> {
    const parsed = parseSearchQuery(query);
    const rows = await searchPublishedBills(testDb.db, parsed?.terms ?? [], 50);
    return rows.map((row) => row.bill.title);
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    september = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sourceUrl: SOURCE,
    });
    november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      sourceUrl: SOURCE,
    });

    await addBill(
      september,
      "令和８年度長野県一般会計補正予算（第２号）案",
      true
    );
    await addBill(
      november,
      "令和８年度長野県一般会計補正予算（第３号）案",
      true
    );
    await addBill(november, "下書きの補正予算案", false);
    await addBill(november, "手数料を100%引き上げる条例案", true);
    await addBill(november, "県立学校の設置条例案", true);

    // 公開している解説の本文にだけ「医療」がある議案。
    const withExplanation = await addBill(november, "病院事業の条例案", true);
    await writeExplanation(
      withExplanation,
      {
        headline: "県立病院の料金を見直します",
        summary: "地域の医療を守るための見直しです。",
        body: "## 何が変わる\n\n山間地の医療の体制を保ちます。",
      },
      true
    );
    // 公開したあとに書き直した、まだ公開していない版。ここにだけある語は当たらない。
    await saveExplanationDraft(testDb.db, withExplanation.id, "standard", {
      headline: "県立病院の料金を見直します",
      summary: "書きかけの要約です。",
      body: "まだ確かめていない書きかけの本文。",
      origin: "human",
      sources: [],
    });

    // 公開していない解説（下書き）だけがある議案。
    const draftExplanation = await addBill(november, "道路の条例案", true);
    await writeExplanation(
      draftExplanation,
      {
        headline: "下書きの解説",
        summary: "下書きの要約",
        body: "除雪の話（下書き）",
      },
      false
    );

    // 解説は公開しているが、議案が下書き。
    const draftBill = await addBill(november, "下書きの議案", false);
    await writeExplanation(
      draftBill,
      {
        headline: "下書きの議案の解説",
        summary: "林業の要約",
        body: "林業の本文",
      },
      true
    );
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("2文字の語で件名を探せる。会期の新しい順に返し、下書きの議案は返さない", async () => {
    expect(await search("予算")).toEqual([
      "令和８年度長野県一般会計補正予算（第３号）案",
      "令和８年度長野県一般会計補正予算（第２号）案",
    ]);
  });

  it("半角で入れた数字でも、全角の件名に当たる", async () => {
    expect(await search("第3号")).toEqual([
      "令和８年度長野県一般会計補正予算（第３号）案",
    ]);
  });

  it("空白で区切った語は、すべてを含むものを返す", async () => {
    expect(await search("補正予算 第２号")).toEqual([
      "令和８年度長野県一般会計補正予算（第２号）案",
    ]);
    expect(await search("補正予算 学校")).toEqual([]);
  });

  it("公開している解説の公開した版の、見出し・要約・本文に当たる", async () => {
    expect(await search("医療")).toEqual(["病院事業の条例案"]);
    expect(await search("山間地")).toEqual(["病院事業の条例案"]);
    expect(await search("料金を見直し")).toEqual(["病院事業の条例案"]);
  });

  it("書きかけの版・下書きの解説・下書きの議案の解説の文には当たらない", async () => {
    expect(await search("書きかけ")).toEqual([]);
    expect(await search("除雪")).toEqual([]);
    expect(await search("林業")).toEqual([]);
    expect(await search("下書き")).toEqual([]);
  });

  it("% と _ は、ふつうの文字として探す", async () => {
    expect(await search("%")).toEqual(["手数料を100%引き上げる条例案"]);
    expect(await search("_")).toEqual([]);
  });

  it("語がなければ、何も返さない", async () => {
    expect(await searchPublishedBills(testDb.db, [], 50)).toEqual([]);
  });

  it("件数の上限まで返す", async () => {
    const rows = await searchPublishedBills(testDb.db, [["条例"]], 2);
    expect(rows).toHaveLength(2);
  });
});
