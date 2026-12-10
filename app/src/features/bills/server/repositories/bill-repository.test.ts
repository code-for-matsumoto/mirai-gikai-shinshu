import { sql } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { formatAssemblySessionName } from "#src/features/assembly-sessions/shared/utils/format-assembly-session-name.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import { BILL_RESULT_LABELS } from "../../shared/utils/bill-labels.ts";
import {
  formatBillNumber,
  parseBillNumber,
} from "../../shared/utils/bill-number.ts";
import {
  type Bill,
  createBill,
  findBillByNumber,
  findBillDetailForAdmin,
  findBillsBySessionIdForAdmin,
  findPublishedBillDetail,
  findPublishedBillsBySessionId,
  type NewBill,
  replaceBillDeliberationSteps,
  updateBillPublishStatus,
} from "./bill-repository.ts";

const SITE = "https://www.pref.nagano.lg.jp/gikai";
const R811_GOVERNOR_PAGE = `${SITE}/giji/teireikai/houkoku/r0811/tijiteisyutugian0811.html`;
const R811_MEMBER_PAGE = `${SITE}/chosa/teireikai/houkoku/r811/giin.html`;
const R809_GOVERNOR_PAGE = `${SITE}/giji/teireikai/houkoku/r0809/tijiteisyutugian0809.html`;
const R809_COMMITTEE_PAGE = `${SITE}/chosa/teireikai/houkoku/r809/iinkai.html`;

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

/** 番号の表記から、議案の入力を作る。 */
function billInput(
  sessionId: number,
  numberText: string,
  rest: Omit<NewBill, "sessionId" | "numberSeries" | "number">
): NewBill {
  const parsed = parseBillNumber(numberText);
  if (!parsed) throw new Error(`番号を読めない: ${numberText}`);
  return {
    sessionId,
    numberSeries: parsed.series,
    number: parsed.number,
    ...rest,
  };
}

/**
 * 令和8年11月定例会の議案（2026-12-10 時点で県議会サイトに出ているもの）。
 * 知事提出議案は閉会日（12月11日）に採決されるので、まだ結果がない。
 */
function r811Bills(sessionId: number): NewBill[] {
  const governor = {
    submitter: "governor",
    introducedOn: "2026-11-26",
    sourceUrl: R811_GOVERNOR_PAGE,
  } as const;
  const member = {
    submitter: "member",
    kind: "opinion",
    decidedOn: "2026-12-04",
    result: "passed_as_is",
    sourceUrl: R811_MEMBER_PAGE,
  } as const;
  return [
    billInput(sessionId, "第1号", {
      ...governor,
      title: "令和８年度長野県一般会計補正予算（第３号）案",
      kind: "budget",
    }),
    billInput(sessionId, "第7号", {
      ...governor,
      title: "一般職の職員の給与に関する条例の一部を改正する条例案",
      kind: "ordinance",
    }),
    billInput(sessionId, "第17号", {
      ...governor,
      title: "当せん金付証票の発売額について",
      kind: "case",
    }),
    billInput(sessionId, "第21号", {
      ...governor,
      title:
        "県営かんがい排水事業小田切地区水路トンネル補強工事変更請負契約の締結について",
      kind: "case",
    }),
    billInput(sessionId, "第35号", {
      ...governor,
      title: "収用委員会委員及び収用委員会予備委員の選任について",
      kind: "personnel",
      introducedOn: "2026-12-01",
      decidedOn: "2026-12-04",
      result: "consented",
    }),
    billInput(sessionId, "報第1号", {
      ...governor,
      title: "交通事故に係る損害賠償の専決処分報告",
      kind: "report",
    }),
    billInput(sessionId, "報第6号", {
      ...governor,
      title: "訴えの提起の専決処分報告",
      kind: "report",
    }),
    billInput(sessionId, "議第1号", {
      ...member,
      title:
        "地方公共団体における情報セキュリティ対策への支援強化を求める意見書（案）",
    }),
    billInput(sessionId, "議第5号", {
      ...member,
      title:
        "障がいのある子どもを育てる家庭の経済的負担軽減を求める意見書（案）",
    }),
  ];
}

describe("bill-repository", () => {
  let testDb: TestDb;
  let november: AssemblySession;
  let september: AssemblySession;

  beforeAll(async () => {
    testDb = await createTestDb();
    november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: `${SITE}/chosa/teireikai/houkoku/r811/index.html`,
    });
    september = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      sessionNumber: 445,
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
      sourceUrl: `${SITE}/chosa/teireikai/houkoku/r809/index.html`,
    });
    for (const input of r811Bills(november.id)) {
      await createBill(testDb.db, input);
    }
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function findByNumber(
    session: AssemblySession,
    numberText: string
  ): Promise<Bill> {
    const parsed = parseBillNumber(numberText);
    if (!parsed) throw new Error(numberText);
    const bill = await findBillByNumber(testDb.db, {
      sessionId: session.id,
      numberSeries: parsed.series,
      number: parsed.number,
    });
    if (!bill) throw new Error(`見つからない: ${numberText}`);
    return bill;
  }

  describe("令和8年11月定例会の議案", () => {
    it("知事提出・専決処分報告・議員提出の議案を、県議会のページと同じ順に返す", async () => {
      const bills = await findBillsBySessionIdForAdmin(testDb.db, november.id);

      expect(
        bills.map(
          (bill) =>
            `${formatBillNumber({ series: bill.numberSeries, number: bill.number })} ${bill.submitter} ${bill.kind}`
        )
      ).toEqual([
        "第1号 governor budget",
        "第7号 governor ordinance",
        "第17号 governor case",
        "第21号 governor case",
        "第35号 governor personnel",
        "報第1号 governor report",
        "報第6号 governor report",
        "議第1号 member opinion",
        "議第5号 member opinion",
      ]);
    });

    it("作った議案は下書きになり、日付は YYYY-MM-DD の文字列のまま返す", async () => {
      const bill = await findByNumber(november, "第35号");

      expect(bill).toMatchObject({
        publishStatus: "draft",
        introducedOn: "2026-12-01",
        decidedOn: "2026-12-04",
        result: "consented",
      });
      expect(bill.result && BILL_RESULT_LABELS[bill.result]).toBe("同意");
    });

    it("採決前の議案と、採決しない報告は、議決日と結果を持たない", async () => {
      for (const numberText of ["第1号", "報第1号"]) {
        const bill = await findByNumber(november, numberText);
        expect(bill).toMatchObject({ decidedOn: null, result: null });
      }
    });

    it("番号は会期ごとに振り直されるので、別の会期なら同じ番号を持てる", async () => {
      const bill = await createBill(testDb.db, {
        sessionId: september.id,
        numberSeries: "governor",
        number: 1,
        title: "令和８年度長野県一般会計補正予算（第２号）案",
        kind: "budget",
        submitter: "governor",
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "passed",
        sourceUrl: R809_GOVERNOR_PAGE,
      });

      expect(bill.sessionId).toBe(september.id);
      expect((await findByNumber(november, "第1号")).title).toBe(
        "令和８年度長野県一般会計補正予算（第３号）案"
      );
    });

    it("同じ会期・区分・連番の議案は、2つ作れない", async () => {
      const [first] = r811Bills(november.id);

      await expectConstraintError(
        createBill(testDb.db, first),
        "UNIQUE constraint failed: bills.session_id, bills.number_series, bills.number"
      );
    });
  });

  describe("公開の状態", () => {
    it("公開ページ用の関数は、下書きを返さない", async () => {
      expect(
        await findPublishedBillsBySessionId(testDb.db, november.id)
      ).toEqual([]);

      const draft = await findByNumber(november, "第7号");
      expect(await findPublishedBillDetail(testDb.db, draft.id)).toBeNull();
      expect((await findBillDetailForAdmin(testDb.db, draft.id))?.bill.id).toBe(
        draft.id
      );
    });

    it("公開した議案だけを、公開ページ用の関数で返す", async () => {
      const personnel = await findByNumber(november, "第35号");
      const opinion = await findByNumber(november, "議第1号");
      await updateBillPublishStatus(testDb.db, opinion.id, "published");
      await updateBillPublishStatus(testDb.db, personnel.id, "published");

      const published = await findPublishedBillsBySessionId(
        testDb.db,
        november.id
      );
      expect(published.map((bill) => bill.id)).toEqual([
        personnel.id,
        opinion.id,
      ]);

      const detail = await findPublishedBillDetail(testDb.db, personnel.id);
      expect(detail?.bill.publishStatus).toBe("published");
      expect(detail && formatAssemblySessionName(detail.session)).toBe(
        "令和8年11月定例会"
      );
      expect(
        (await findBillsBySessionIdForAdmin(testDb.db, november.id)).length
      ).toBe(9);
    });

    it("下書きに戻すと、公開ページ用の関数から消える", async () => {
      const opinion = await findByNumber(november, "議第1号");
      await updateBillPublishStatus(testDb.db, opinion.id, "draft");

      expect(await findPublishedBillDetail(testDb.db, opinion.id)).toBeNull();
      expect(
        (await findPublishedBillsBySessionId(testDb.db, november.id)).map(
          (bill) => bill.id
        )
      ).not.toContain(opinion.id);
    });

    it("公開の状態を変えると、更新日時を入れ直す", async () => {
      const bill = await findByNumber(november, "議第5号");
      // 作成時と同じ秒にならないよう、更新日時を過去にしておく。
      await testDb.db.run(
        sql`update bills set updated_at = '2000-01-01T00:00:00Z' where id = ${bill.id}`
      );
      await updateBillPublishStatus(testDb.db, bill.id, "published");

      const updated = await findByNumber(november, "議第5号");
      expect(updated.updatedAt).not.toBe("2000-01-01T00:00:00Z");
      expect(updated.updatedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
      );
    });
  });

  describe("審議の経過", () => {
    it("上程 → 採決の経過を、起きた順に返す", async () => {
      const bill = await findByNumber(november, "第35号");
      await replaceBillDeliberationSteps(testDb.db, bill.id, [
        { step: "decided", occurredOn: "2026-12-04", result: "consented" },
        { step: "introduced", occurredOn: "2026-12-01" },
      ]);

      const detail = await findBillDetailForAdmin(testDb.db, bill.id);

      expect(
        detail?.steps.map((step) => [step.step, step.occurredOn, step.result])
      ).toEqual([
        ["introduced", "2026-12-01", null],
        ["decided", "2026-12-04", "consented"],
      ]);
    });

    it("置き換えるので、やり直しても経過が重複しない", async () => {
      const bill = await findByNumber(november, "第35号");
      const steps = [
        { step: "introduced", occurredOn: "2026-12-01" },
        { step: "decided", occurredOn: "2026-12-04", result: "consented" },
      ] as const;
      await replaceBillDeliberationSteps(testDb.db, bill.id, [...steps]);
      await replaceBillDeliberationSteps(testDb.db, bill.id, [...steps]);

      expect(
        (await findBillDetailForAdmin(testDb.db, bill.id))?.steps
      ).toHaveLength(2);

      await replaceBillDeliberationSteps(testDb.db, bill.id, []);
      expect((await findBillDetailForAdmin(testDb.db, bill.id))?.steps).toEqual(
        []
      );
    });

    it("予算案を複数の委員会に付託した経過を持てる（委員会名は例）", async () => {
      const bill = await findByNumber(november, "第1号");
      await replaceBillDeliberationSteps(testDb.db, bill.id, [
        { step: "introduced", occurredOn: "2026-11-26" },
        {
          step: "referred",
          occurredOn: "2026-12-04",
          committeeName: "総務企画警察委員会",
        },
        {
          step: "referred",
          occurredOn: "2026-12-04",
          committeeName: "農政林務委員会",
        },
        {
          step: "committee_decided",
          occurredOn: "2026-12-09",
          committeeName: "農政林務委員会",
          result: "passed",
        },
      ]);

      const detail = await findBillDetailForAdmin(testDb.db, bill.id);

      expect(
        detail?.steps.map((step) => [step.step, step.committeeName])
      ).toEqual([
        ["introduced", null],
        ["referred", "総務企画警察委員会"],
        ["referred", "農政林務委員会"],
        ["committee_decided", "農政林務委員会"],
      ]);
    });

    it("継続審査になった決算の議案を表せる（令和8年9月定例会 第14号）", async () => {
      const bill = await createBill(testDb.db, {
        sessionId: september.id,
        numberSeries: "governor",
        number: 14,
        title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
        kind: "accounts",
        submitter: "governor",
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "continued",
        sourceUrl: R809_GOVERNOR_PAGE,
      });
      await replaceBillDeliberationSteps(testDb.db, bill.id, [
        { step: "introduced", occurredOn: "2026-09-24" },
        { step: "decided", occurredOn: "2026-10-14", result: "continued" },
      ]);

      const detail = await findBillDetailForAdmin(testDb.db, bill.id);

      expect(detail?.bill.result).toBe("continued");
      expect(detail?.steps.at(-1)?.result).toBe("continued");
    });

    it("経過の段階に合わない委員会名・結果は、CHECK 制約で弾く", async () => {
      const bill = await findByNumber(november, "第7号");

      for (const [step, constraint] of [
        [
          { step: "referred", occurredOn: "2026-12-04" },
          "committee_name_check",
        ],
        [{ step: "decided", occurredOn: "2026-12-11" }, "result_step_check"],
        [
          { step: "introduced", occurredOn: "2026-11-26", result: "passed" },
          "result_step_check",
        ],
        [
          {
            step: "introduced",
            occurredOn: "2026-11-26",
            committeeName: "総務企画警察委員会",
          },
          "committee_name_check",
        ],
        [{ step: "introduced", occurredOn: "2026-11-31" }, "occurred_on_check"],
      ] as const) {
        await expectConstraintError(
          replaceBillDeliberationSteps(testDb.db, bill.id, [step]),
          `CHECK constraint failed: bill_deliberation_steps_${constraint}`
        );
      }
    });

    it("経過の書き込みに失敗したら、元の経過を残す", async () => {
      const bill = await findByNumber(november, "第35号");
      await replaceBillDeliberationSteps(testDb.db, bill.id, [
        { step: "introduced", occurredOn: "2026-12-01" },
      ]);

      await expectConstraintError(
        replaceBillDeliberationSteps(testDb.db, bill.id, [
          { step: "decided", occurredOn: "2026-12-04" },
        ]),
        "bill_deliberation_steps_result_step_check"
      );

      expect(
        (await findBillDetailForAdmin(testDb.db, bill.id))?.steps.map(
          (step) => step.step
        )
      ).toEqual(["introduced"]);
    });
  });

  describe("委員会提出議案", () => {
    it("提出した委員会の名前を持てる（令和8年9月定例会 委第2号）", async () => {
      const bill = await createBill(testDb.db, {
        sessionId: september.id,
        numberSeries: "committee",
        number: 2,
        title: "就農準備資金等に係る年齢要件の引上げを求める意見書（案）",
        kind: "opinion",
        submitter: "committee",
        submittingCommittee: "農政林務委員会",
        decidedOn: "2026-10-14",
        result: "passed_as_is",
        sourceUrl: R809_COMMITTEE_PAGE,
      });

      expect(
        formatBillNumber({ series: bill.numberSeries, number: bill.number })
      ).toBe("委第2号");
      expect(bill.submittingCommittee).toBe("農政林務委員会");
    });
  });

  describe("CHECK 制約と外部キー", () => {
    const base = (sessionId: number): NewBill => ({
      sessionId,
      numberSeries: "governor",
      number: 100,
      title: "テスト用の議案",
      submitter: "governor",
      sourceUrl: R811_GOVERNOR_PAGE,
    });

    it("種類を渡さなければ「不明」にする", async () => {
      const bill = await createBill(testDb.db, base(november.id));

      expect(bill.kind).toBe("unknown");
    });

    it.each([
      [
        "番号の区分と提出者が合わない",
        { numberSeries: "member", submitter: "governor" },
        "submitter_by_series_check",
      ],
      [
        "委員会提出でないのに提出委員会がある",
        { submittingCommittee: "農政林務委員会" },
        "submitting_committee_check",
      ],
      [
        "議決日がないのに結果がある",
        { result: "passed" },
        "result_decided_on_check",
      ],
      [
        "結果がないのに議決日がある",
        { decidedOn: "2026-12-11" },
        "result_decided_on_check",
      ],
      [
        "上程日より前の議決日",
        {
          introducedOn: "2026-12-01",
          decidedOn: "2026-11-30",
          result: "passed",
        },
        "decided_after_introduced_check",
      ],
      ["暦にない上程日", { introducedOn: "2026-11-31" }, "introduced_on_check"],
      ["0の連番", { number: 0 }, "number_check"],
      ["空の件名", { title: "  " }, "title_check"],
      ["定義にない種類", { kind: "treaty" }, "kind_check"],
      [
        "定義にない結果",
        { decidedOn: "2026-12-11", result: "adopted" },
        "result_check",
      ],
      [
        "定義にない番号の区分",
        { numberSeries: "petition" },
        "number_series_check",
      ],
    ])("弾く: %s", async (_, override, constraint) => {
      await expectConstraintError(
        createBill(testDb.db, {
          ...base(november.id),
          number: 200,
          ...(override as Partial<NewBill>),
        }),
        `CHECK constraint failed: bills_${constraint}`
      );
    });

    it("ない会期の議案は作れない", async () => {
      await expectConstraintError(
        createBill(testDb.db, base(99999)),
        "FOREIGN KEY constraint failed"
      );
    });
  });
});
