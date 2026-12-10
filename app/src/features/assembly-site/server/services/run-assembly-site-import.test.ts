import {
  assemblySessions,
  billChangeCandidates,
  bills,
  fetchRecords,
  petitionChangeCandidates,
  petitions,
  questionNoticeSnapshots,
  questionNotices,
} from "@schema";
import { asc, eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { updateBillPublishStatus } from "#src/features/bills/server/repositories/bill-repository.ts";
import { formatBillNumber } from "#src/features/bills/shared/utils/bill-number.ts";
import { formatPetitionNumber } from "#src/features/petitions/shared/utils/petition-number.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  containsPetitionerMarker,
  withPetitionerMarker,
} from "../../shared/utils/fixtures/petitioner-marker.ts";
import {
  FIXTURE_URLS,
  readFixture,
} from "../../shared/utils/fixtures/read-fixture.ts";
import type { ImportDeps } from "./assembly-site-import.ts";
import {
  type ImportRunner,
  runAssemblySiteImport,
} from "./run-assembly-site-import.ts";
import type { PageFetcher } from "./site-fetcher.ts";

/** 保存した HTML を返す、県議会サイトの代わり。 */
const PAGES: Record<string, string> = {
  [FIXTURE_URLS.sessionList]: "session-list.html",
  [FIXTURE_URLS.r0811Session]: "r0811-session.html",
  [FIXTURE_URLS.r0811Schedule]: "r0811-schedule.html",
  [FIXTURE_URLS.r0811Governor]: "r0811-governor.html",
  [FIXTURE_URLS.r0811Member]: "r0811-member.html",
  [FIXTURE_URLS.r0809Session]: "r0809-session.html",
  [FIXTURE_URLS.r0809Schedule]: "r0809-schedule.html",
  [FIXTURE_URLS.r0809Governor]: "r0809-governor.html",
  [FIXTURE_URLS.r0809Committee]: "r0809-committee.html",
  [FIXTURE_URLS.r0809Member]: "r0809-member.html",
  [FIXTURE_URLS.r0811Petitions]: "r0811-petitions.html",
  [FIXTURE_URLS.r0809Petitions]: "r0809-petitions.html",
  [FIXTURE_URLS.r0811Questions]: "r0811-questions.html",
  [FIXTURE_URLS.r0809Questions]: "r0809-questions.html",
};

const encoder = new TextEncoder();

function createFakeFetcher(
  overrides: Record<string, string | Error> = {}
): PageFetcher & { requested: string[] } {
  const requested: string[] = [];
  const fetcher = async (url: string) => {
    requested.push(url);
    const override = overrides[url];
    if (override instanceof Error) {
      throw override;
    }
    const html = override ?? (PAGES[url] ? readFixture(PAGES[url]) : undefined);
    if (html === undefined) {
      return { status: 404, contentType: "text/html", body: new Uint8Array() };
    }
    return {
      status: 200,
      contentType: "text/html",
      body: encoder.encode(html),
    };
  };
  return Object.assign(fetcher, { requested });
}

function createRunner(): ImportRunner & { pauses: number } {
  const runner = {
    pauses: 0,
    step: <T>(_name: string, run: () => Promise<T>) => run(),
    pause: async () => {
      runner.pauses += 1;
    },
  };
  return runner;
}

const TODAY = "2026-12-10";

describe("runAssemblySiteImport", () => {
  let testDb: TestDb;
  let deps: ImportDeps;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function billNumbersBySession() {
    const rows = await testDb.db
      .select({
        month: assemblySessions.month,
        numberSeries: bills.numberSeries,
        number: bills.number,
      })
      .from(bills)
      .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
      .orderBy(asc(bills.id));
    const result: Record<number, string[]> = {};
    for (const row of rows) {
      result[row.month] ??= [];
      result[row.month].push(
        formatBillNumber({ series: row.numberSeries, number: row.number })
      );
    }
    return result;
  }

  async function petitionNumbersBySession() {
    const rows = await testDb.db
      .select({
        month: assemblySessions.month,
        kind: petitions.kind,
        number: petitions.number,
      })
      .from(petitions)
      .innerJoin(assemblySessions, eq(petitions.sessionId, assemblySessions.id))
      .orderBy(asc(petitions.id));
    const result: Record<number, string[]> = {};
    for (const row of rows) {
      result[row.month] ??= [];
      result[row.month].push(formatPetitionNumber(row));
    }
    return result;
  }

  async function findPetition(month: number, numberText: string) {
    const rows = await testDb.db
      .select({ petition: petitions, month: assemblySessions.month })
      .from(petitions)
      .innerJoin(
        assemblySessions,
        eq(petitions.sessionId, assemblySessions.id)
      );
    const found = rows.find(
      (row) =>
        row.month === month && formatPetitionNumber(row.petition) === numberText
    );
    if (!found) throw new Error(`${month}月の${numberText}がない`);
    return found.petition;
  }

  async function findBill(month: number, numberText: string) {
    const rows = await testDb.db
      .select({ bill: bills, month: assemblySessions.month })
      .from(bills)
      .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id));
    const found = rows.find(
      (row) =>
        row.month === month &&
        formatBillNumber({
          series: row.bill.numberSeries,
          number: row.bill.number,
        }) === numberText
    );
    if (!found) throw new Error(`${month}月の${numberText}がない`);
    return found.bill;
  }

  it("一覧 → 会期のページ → 会期日程・議案の一覧を辿り、会期と議案を下書きで取り込む", async () => {
    const fetcher = createFakeFetcher();
    deps = { db: testDb.db, fetchPage: fetcher };
    const runner = createRunner();
    const result = await runAssemblySiteImport(deps, runner, { today: TODAY });

    // 令和9年2月定例会（まだページがない）、11月、9月を選ぶ。古い会期から読む。
    expect(result).toEqual({
      pages: 11,
      petitionPages: 2,
      questionNoticePages: 2,
      sessions: [FIXTURE_URLS.r0809Session, FIXTURE_URLS.r0811Session],
      skipped: [],
    });
    expect(runner.pauses).toBe(14);
    expect(fetcher.requested.at(-1)).toBe(
      "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r902.html"
    );

    const sessions = await testDb.db
      .select()
      .from(assemblySessions)
      .orderBy(asc(assemblySessions.month));
    expect(
      sessions.map(({ year, month, openedOn, closedOn, sourceUrl }) => ({
        year,
        month,
        openedOn,
        closedOn,
        sourceUrl,
      }))
    ).toEqual([
      {
        year: 2026,
        month: 9,
        openedOn: "2026-09-24",
        closedOn: "2026-10-14",
        sourceUrl: FIXTURE_URLS.r0809Session,
      },
      {
        year: 2026,
        month: 11,
        openedOn: "2026-11-26",
        closedOn: "2026-12-11",
        sourceUrl: FIXTURE_URLS.r0811Session,
      },
    ]);

    expect(await billNumbersBySession()).toEqual({
      9: [
        "第1号",
        "第2号",
        "第3号",
        "第13号",
        "第14号",
        "第15号",
        "第16号",
        "報第1号",
        "報第2号",
        "報第3号",
        "報第12号",
        "委第1号",
        "委第2号",
        "委第3号",
        "議第1号",
        "議第2号",
        "議第3号",
        "議第16号",
      ],
      11: [
        "第35号",
        "第1号",
        "第2号",
        "第3号",
        "第4号",
        "第5号",
        "報第8号",
        "議第1号",
        "議第2号",
        "議第3号",
        "議第4号",
        "議第5号",
      ],
    });

    expect(await findBill(9, "第14号")).toMatchObject({
      title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
      kind: "accounts",
      submitter: "governor",
      introducedOn: "2026-09-24",
      decidedOn: "2026-10-14",
      result: "continued",
      sourceUrl: FIXTURE_URLS.r0809Governor,
      publishStatus: "draft",
    });
    expect(await findBill(9, "委第2号")).toMatchObject({
      kind: "opinion",
      submitter: "committee",
      submittingCommittee: "農政林務委員会",
      result: "passed_as_is",
    });
    expect(await findBill(11, "第1号")).toMatchObject({
      kind: "budget",
      result: null,
      decidedOn: null,
    });

    expect(await petitionNumbersBySession()).toEqual({
      9: ["請第18号", "陳第757号", "陳第758号", "陳第759号"],
      11: ["陳第806号", "陳第807号", "陳第808号"],
    });
    expect(await findPetition(9, "陳第757号")).toMatchObject({
      result: "adopted",
      decidedOn: "2026-10-14",
      sourceUrl: FIXTURE_URLS.r0809Petitions,
      publishStatus: "draft",
      committeeName: null,
    });
    expect(await findPetition(11, "陳第806号")).toMatchObject({
      result: null,
      decidedOn: null,
    });

    // 発言通告は、会期ごとに下書きの版になる。名簿を公開していないので、
    // 発言者は名簿とつながらず、全員が確認待ちになる（黙って落とさない）。
    const snapshots = await testDb.db
      .select()
      .from(questionNoticeSnapshots)
      .orderBy(asc(questionNoticeSnapshots.id));
    expect(snapshots.map((snapshot) => snapshot.status)).toEqual([
      "draft",
      "draft",
    ]);
    expect(snapshots.map((snapshot) => snapshot.sourceUrl)).toEqual([
      FIXTURE_URLS.r0809Questions,
      FIXTURE_URLS.r0811Questions,
    ]);
    const notices = await testDb.db.select().from(questionNotices);
    expect(notices.length).toBeGreaterThan(0);
    expect(new Set(notices.map((notice) => notice.memberLink))).toEqual(
      new Set(["pending"])
    );

    const records = await testDb.db.select().from(fetchRecords);
    expect(records).toHaveLength(15);
    expect(
      records.filter((record) => record.outcome === "succeeded")
    ).toHaveLength(14);
    expect(records.at(-1)).toMatchObject({
      outcome: "fetch_failed",
      httpStatus: 404,
      errorKind: "http_status",
      contentHash: null,
    });
    expect(
      records.find((record) => record.url === FIXTURE_URLS.r0811Governor)
    ).toMatchObject({
      pageKind: "bill_list",
      httpStatus: 200,
      changed: true,
      outcome: "succeeded",
      summary: expect.objectContaining({ bills: 7, created: 7 }),
    });
    // 前の会期に付託された分のうち、DB にない会期のものは取り込まず、記録に残す。
    expect(
      records.find((record) => record.url === FIXTURE_URLS.r0811Petitions)
    ).toMatchObject({
      pageKind: "petition_list",
      outcome: "succeeded",
      summary: expect.objectContaining({
        // ページに載っている数（取り込まなかった前の会期の分を含む）。
        petitions: 6,
        created: 3,
        skippedSessions: ["令和7年11月定例会"],
      }),
    });
  });

  it("同じページをもう一度取得しても、議案も請願・陳情も候補も重複しない", async () => {
    const before = await billNumbersBySession();
    const petitionsBefore = await petitionNumbersBySession();
    await runAssemblySiteImport(deps, createRunner(), { today: TODAY });
    expect(await billNumbersBySession()).toEqual(before);
    expect(await petitionNumbersBySession()).toEqual(petitionsBefore);
    expect(await testDb.db.select().from(billChangeCandidates)).toEqual([]);
    expect(await testDb.db.select().from(petitionChangeCandidates)).toEqual([]);

    const governor = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.url, FIXTURE_URLS.r0811Governor))
      .orderBy(asc(fetchRecords.id));
    expect(governor.map((record) => record.changed)).toEqual([true, false]);
    expect(governor[1].summary).toMatchObject({
      created: 0,
      updated: 0,
      unchanged: 7,
    });
  });

  it("公開済みの議案は書き換えず、議決結果の変化を変更の候補として1つだけ残す", async () => {
    const bill = await findBill(9, "第14号");
    await updateBillPublishStatus(testDb.db, bill.id, "published");

    // 11月定例会のページに、9月定例会の継続審査の議案の議決が載った。
    const decided = readFixture("r0811-governor.html").replace(
      '<p><a href="#tmp_header">',
      "<h2>令和8年9月定例会提出分</h2>" +
        "<p>知事提出議案（令和8年9月24日上程・令和8年12月11日原案可決及び認定）</p>" +
        "<table><tr><th>番号</th><th>件名</th></tr>" +
        "<tr><td>第14号</td><td>令和７年度長野県一般会計及び特別会計の決算の認定について</td></tr>" +
        "<tr><td>第15号</td><td>令和７年度長野県企業特別会計剰余金の処分及び決算の認定について</td></tr>" +
        '</table><p><a href="#tmp_header">'
    );
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0811Governor]: decided,
    });
    const run = () =>
      runAssemblySiteImport(
        { db: testDb.db, fetchPage: fetcher },
        createRunner(),
        {
          today: TODAY,
        }
      );
    await run();

    // 公開済みの第14号は変わらず、候補が残る。
    expect(await findBill(9, "第14号")).toMatchObject({
      decidedOn: "2026-10-14",
      result: "continued",
      publishStatus: "published",
    });
    const candidates = await testDb.db.select().from(billChangeCandidates);
    expect(candidates).toEqual([
      expect.objectContaining({
        billId: bill.id,
        status: "pending",
        sourceUrl: FIXTURE_URLS.r0811Governor,
        changes: [
          { field: "decidedOn", from: "2026-10-14", to: "2026-12-11" },
          {
            field: "result",
            from: "continued",
            to: "passed_as_is_and_certified",
          },
        ],
      }),
    ]);
    // 下書きの第15号には、そのまま反映する。9月定例会のページを読み直しても戻らない。
    expect(await findBill(9, "第15号")).toMatchObject({
      decidedOn: "2026-12-11",
      result: "passed_as_is_and_certified",
      sourceUrl: FIXTURE_URLS.r0809Governor,
    });

    await run();
    expect(await testDb.db.select().from(billChangeCandidates)).toHaveLength(1);
    expect(await findBill(9, "第15号")).toMatchObject({
      result: "passed_as_is_and_certified",
    });
  });

  it("ページの形が変わって読めなければ、失敗として記録し、議案は消さない", async () => {
    const before = await billNumbersBySession();
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0811Member]:
        "<h1>議員提出議案</h1><p>このページは移転しました</p>",
      [FIXTURE_URLS.r0809Member]: new Error("connect ECONNREFUSED"),
    });
    await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      {
        today: TODAY,
      }
    );

    expect(await billNumbersBySession()).toEqual(before);
    const [unreadable] = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.url, FIXTURE_URLS.r0811Member))
      .orderBy(asc(fetchRecords.id))
      .then((rows) => rows.slice(-1));
    expect(unreadable).toMatchObject({
      outcome: "unreadable",
      httpStatus: 200,
      changed: true,
      errorKind: "table_not_found",
      errorMessage: "「番号」と「件名」の列のある表がない: 議案の一覧",
    });
    const [failed] = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.url, FIXTURE_URLS.r0809Member))
      .orderBy(asc(fetchRecords.id))
      .then((rows) => rows.slice(-1));
    expect(failed).toMatchObject({
      outcome: "fetch_failed",
      httpStatus: null,
      errorKind: "network",
      errorMessage: "connect ECONNREFUSED",
    });
  });

  it("ページから消えた議案は消さず、記録に残す", async () => {
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0811Member]: readFixture("r0811-member.html").replace(
        /<tr>\s*<td>\s*<p align="center">議第5号[\s\S]*?<\/tr>/,
        ""
      ),
    });
    await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      {
        today: TODAY,
      }
    );
    expect(await findBill(11, "議第5号")).toBeDefined();
    const [record] = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.url, FIXTURE_URLS.r0811Member))
      .orderBy(asc(fetchRecords.id))
      .then((rows) => rows.slice(-1));
    expect(record.summary).toMatchObject({ bills: 4, missing: ["議第5号"] });
  });

  it("1回に取得するページ数に上限がある", async () => {
    const fetcher = createFakeFetcher();
    const result = await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY, maxPages: 3 }
    );
    expect(result.pages).toBe(3);
    // 9月定例会の請願・陳情の一覧と発言通告は、議案とは別の上限で読む。
    expect(fetcher.requested).toEqual([
      FIXTURE_URLS.sessionList,
      FIXTURE_URLS.r0809Session,
      FIXTURE_URLS.r0809Schedule,
      FIXTURE_URLS.r0809Petitions,
      FIXTURE_URLS.r0809Questions,
    ]);
    expect(result.skipped).toEqual([
      FIXTURE_URLS.r0809Governor,
      FIXTURE_URLS.r0809Committee,
      FIXTURE_URLS.r0809Member,
      FIXTURE_URLS.r0811Session,
      "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r902.html",
    ]);
    expect(result.petitionPages).toBe(1);
  });

  it("請願・陳情の一覧のページの上限は、議案のページの上限とは別にある", async () => {
    const fetcher = createFakeFetcher();
    const result = await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY, maxPetitionPages: 1 }
    );
    expect(result.pages).toBe(11);
    expect(result.petitionPages).toBe(1);
    expect(result.skipped).toEqual([FIXTURE_URLS.r0811Petitions]);
  });

  it("発言通告のページの上限も、議案のページの上限とは別にある", async () => {
    const fetcher = createFakeFetcher();
    const result = await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY, maxQuestionNoticePages: 1 }
    );
    expect(result.pages).toBe(11);
    expect(result.questionNoticePages).toBe(1);
    expect(result.skipped).toEqual([FIXTURE_URLS.r0811Questions]);
  });

  it("会期を指定すると、日付に関係なくその会期だけを読む", async () => {
    const fetcher = createFakeFetcher();
    const result = await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      {
        today: "2027-06-01",
        terms: [{ kind: "regular", year: 2026, month: 9 }],
      }
    );
    expect(result.sessions).toEqual([FIXTURE_URLS.r0809Session]);
    expect(result.pages).toBe(6);
    expect(result.petitionPages).toBe(1);
  });

  it("公開済みの請願・陳情は書き換えず、結果の変化を変更の候補にする", async () => {
    const petition = await findPetition(11, "陳第806号");
    await testDb.db
      .update(petitions)
      .set({ publishStatus: "published" })
      .where(eq(petitions.id, petition.id));
    // 11月定例会の陳情の結果が決まった（806・807号を採択）。
    const decided = readFixture("r0811-petitions.html")
      .replace(
        "までに受け付けた陳情</p>",
        "までに受け付けた陳情・令和8年12月11日決定</p>"
      )
      .replace('<td align="center">&nbsp;</td>', '<td align="center">採択</td>')
      .replace(
        '<td align="center">&nbsp;</td>',
        '<td align="center">採択</td>'
      );
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0811Petitions]: decided,
    });
    await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY }
    );
    expect(await findPetition(11, "陳第806号")).toMatchObject({
      result: null,
      publishStatus: "published",
    });
    expect(await testDb.db.select().from(petitionChangeCandidates)).toEqual([
      expect.objectContaining({
        petitionId: petition.id,
        status: "pending",
        sourceUrl: FIXTURE_URLS.r0811Petitions,
        changes: [
          { field: "result", from: null, to: "adopted" },
          { field: "decidedOn", from: null, to: "2026-12-11" },
        ],
      }),
    ]);
    // 下書きの陳第807号には、そのまま反映する。審査中の808号は変わらない。
    expect(await findPetition(11, "陳第807号")).toMatchObject({
      result: "adopted",
      decidedOn: "2026-12-11",
    });
    expect(await findPetition(11, "陳第808号")).toMatchObject({
      result: null,
    });
  });
});

describe("runAssemblySiteImport と請願者の名前・住所", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function dumpTables() {
    return JSON.stringify([
      await testDb.db.select().from(petitions),
      await testDb.db.select().from(petitionChangeCandidates),
      await testDb.db.select().from(fetchRecords),
    ]);
  }

  it("請願者の欄は、DB にも取得の記録にも残らない", async () => {
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0809Petitions]: withPetitionerMarker(
        readFixture("r0809-petitions.html")
      ),
      [FIXTURE_URLS.r0811Petitions]: withPetitionerMarker(
        readFixture("r0811-petitions.html")
      ),
    });
    const result = await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY }
    );
    expect(result.petitionPages).toBe(2);
    expect(await testDb.db.select().from(petitions)).toHaveLength(7);
    expect(containsPetitionerMarker(await dumpTables())).toBe(false);
  });

  it("請願者の欄の文字がある行が読めなかったときも、記録の文言にその文字を入れない", async () => {
    const broken = readFixture("r0811-petitions.html").replace(
      "陳第807号",
      "（請願者の欄）"
    );
    const fetcher = createFakeFetcher({
      [FIXTURE_URLS.r0811Petitions]: withPetitionerMarker(broken),
    });
    await runAssemblySiteImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { today: TODAY }
    );
    const [record] = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.url, FIXTURE_URLS.r0811Petitions))
      .orderBy(asc(fetchRecords.id))
      .then((rows) => rows.slice(-1));
    expect(record.outcome).toBe("unreadable");
    expect(record.errorMessage).toMatch(/つ目の表の\d+行目/);
    expect(containsPetitionerMarker(await dumpTables())).toBe(false);
  });
});
