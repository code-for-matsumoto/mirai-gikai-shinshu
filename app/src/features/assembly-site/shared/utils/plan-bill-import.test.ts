import { describe, expect, it } from "vitest";
import {
  type ExistingBill,
  type ExistingCandidate,
  type IncomingBill,
  planBillImport,
} from "./plan-bill-import.ts";

const PAGE = "https://example.test/r0809/tijiteisyutugian0809.html";
const LATER_PAGE = "https://example.test/r0811/tijiteisyutugian0811.html";

function incoming(overrides: Partial<IncomingBill> = {}): IncomingBill {
  return {
    sessionId: 1,
    numberSeries: "governor",
    number: 14,
    title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
    submittingCommittee: null,
    introducedOn: "2026-09-24",
    decidedOn: "2026-10-14",
    result: "continued",
    ...overrides,
  };
}

function existing(overrides: Partial<ExistingBill> = {}): ExistingBill {
  return {
    id: 10,
    sessionId: 1,
    numberSeries: "governor",
    number: 14,
    title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
    kind: "accounts",
    kindSetManually: false,
    submittingCommittee: null,
    introducedOn: "2026-09-24",
    decidedOn: "2026-10-14",
    result: "continued",
    sourceUrl: PAGE,
    publishStatus: "draft",
    ...overrides,
  };
}

function plan(input: {
  incoming?: IncomingBill[];
  existingBills?: ExistingBill[];
  existingCandidates?: ExistingCandidate[];
  pageUrl?: string;
}) {
  return planBillImport({
    pageUrl: input.pageUrl ?? PAGE,
    incoming: input.incoming ?? [],
    existingBills: input.existingBills ?? [],
    existingCandidates: input.existingCandidates ?? [],
  });
}

const EMPTY = {
  creates: [],
  updates: [],
  candidateCreates: [],
  candidateUpdates: [],
  candidateDeletes: [],
  missing: [],
};

describe("planBillImport: DB にない議案", () => {
  it("下書きとして作り、種類を件名から判断し、提出者を番号の区分から決める", () => {
    const result = plan({
      incoming: [
        incoming(),
        incoming({
          numberSeries: "committee",
          number: 1,
          title: "就農準備資金等に係る年齢要件の引上げを求める意見書（案）",
          submittingCommittee: "農政林務委員会",
          introducedOn: null,
          result: "passed_as_is",
        }),
      ],
    });
    expect(result.creates).toEqual([
      {
        sessionId: 1,
        numberSeries: "governor",
        number: 14,
        title: "令和７年度長野県一般会計及び特別会計の決算の認定について",
        kind: "accounts",
        submitter: "governor",
        submittingCommittee: null,
        introducedOn: "2026-09-24",
        decidedOn: "2026-10-14",
        result: "continued",
        sourceUrl: PAGE,
      },
      expect.objectContaining({
        numberSeries: "committee",
        kind: "opinion",
        submitter: "committee",
        submittingCommittee: "農政林務委員会",
      }),
    ]);
  });

  it("同じページに同じ番号が2回あっても、1件だけ作る", () => {
    const result = plan({ incoming: [incoming(), incoming()] });
    expect(result.creates).toHaveLength(1);
  });
});

describe("planBillImport: 下書きの議案", () => {
  it("読んだ内容で更新する", () => {
    const result = plan({
      existingBills: [existing({ decidedOn: null, result: null })],
      incoming: [incoming()],
    });
    expect(result).toEqual({
      ...EMPTY,
      updates: [
        {
          billId: 10,
          values: { decidedOn: "2026-10-14", result: "continued" },
        },
      ],
      unchanged: 0,
    });
  });

  it("同じ内容なら何もしない", () => {
    const result = plan({
      existingBills: [existing()],
      incoming: [incoming()],
    });
    expect(result).toEqual({ ...EMPTY, unchanged: 1 });
  });

  it("件名が変われば種類も判断し直す。ただし手で直した種類は上書きしない", () => {
    const changed = incoming({ title: "長野県景観条例の一部を改正する条例案" });
    expect(
      plan({
        existingBills: [existing({ kind: "unknown" })],
        incoming: [changed],
      }).updates
    ).toEqual([
      {
        billId: 10,
        values: {
          title: "長野県景観条例の一部を改正する条例案",
          kind: "ordinance",
        },
      },
    ]);
    expect(
      plan({
        existingBills: [existing({ kind: "other", kindSetManually: true })],
        incoming: [changed],
      }).updates
    ).toEqual([
      { billId: 10, values: { title: "長野県景観条例の一部を改正する条例案" } },
    ]);
  });

  it("ページに書かれていない値（空）は、DB の値を残す", () => {
    const result = plan({
      existingBills: [existing()],
      incoming: [
        incoming({ introducedOn: null, decidedOn: null, result: null }),
      ],
    });
    expect(result.updates).toEqual([]);
    expect(result.unchanged).toBe(1);
  });

  it("継続審査の議案: 後の会期のページの議決で更新し、前の会期のページを読み直しても戻さない", () => {
    const final = incoming({
      decidedOn: "2026-12-11",
      result: "passed_as_is_and_certified",
    });
    expect(
      plan({
        pageUrl: LATER_PAGE,
        existingBills: [existing()],
        incoming: [final],
      }).updates
    ).toEqual([
      {
        billId: 10,
        values: {
          decidedOn: "2026-12-11",
          result: "passed_as_is_and_certified",
        },
      },
    ]);
    const reread = plan({
      existingBills: [
        existing({
          decidedOn: "2026-12-11",
          result: "passed_as_is_and_certified",
        }),
      ],
      incoming: [incoming()],
    });
    expect(reread.updates).toEqual([]);
  });

  it("判断待ちの候補が残っていれば消す（下書きには直接反映するため）", () => {
    const result = plan({
      existingBills: [existing()],
      existingCandidates: [
        {
          id: 5,
          billId: 10,
          status: "pending",
          changes: [{ field: "title", from: "a", to: "b" }],
        },
      ],
      incoming: [incoming()],
    });
    expect(result.candidateDeletes).toEqual([5]);
  });
});

describe("planBillImport: 公開済みの議案", () => {
  const published = existing({ publishStatus: "published" });
  const certified = incoming({
    decidedOn: "2026-12-11",
    result: "passed_as_is_and_certified",
  });
  const changes = [
    { field: "decidedOn", from: "2026-10-14", to: "2026-12-11" },
    { field: "result", from: "continued", to: "passed_as_is_and_certified" },
  ] as const;

  it("書き換えず、違いを変更の候補として作る", () => {
    const result = plan({ existingBills: [published], incoming: [certified] });
    expect(result).toEqual({
      ...EMPTY,
      candidateCreates: [{ billId: 10, changes }],
      unchanged: 0,
    });
  });

  it("同じ違いの判断待ちの候補があれば、何もしない（重複させない）", () => {
    const result = plan({
      existingBills: [published],
      existingCandidates: [
        { id: 5, billId: 10, status: "pending", changes: [...changes] },
      ],
      incoming: [certified],
    });
    expect(result).toEqual({ ...EMPTY, unchanged: 1 });
  });

  it("違いが変われば、判断待ちの候補を置き換える", () => {
    const result = plan({
      existingBills: [published],
      existingCandidates: [
        {
          id: 5,
          billId: 10,
          status: "pending",
          changes: [{ field: "title", from: "a", to: "b" }],
        },
      ],
      incoming: [certified],
    });
    expect(result.candidateUpdates).toEqual([{ candidateId: 5, changes }]);
  });

  it("違いがなくなれば、判断待ちの候補を消す", () => {
    const result = plan({
      existingBills: [published],
      existingCandidates: [
        { id: 5, billId: 10, status: "pending", changes: [...changes] },
      ],
      incoming: [incoming()],
    });
    expect(result.candidateDeletes).toEqual([5]);
    expect(result.candidateCreates).toEqual([]);
  });

  it("管理者が反映しないとした違いは、もう一度は候補にしない", () => {
    const result = plan({
      existingBills: [published],
      existingCandidates: [
        { id: 5, billId: 10, status: "dismissed", changes: [...changes] },
      ],
      incoming: [certified],
    });
    expect(result).toEqual({ ...EMPTY, unchanged: 1 });
  });

  it("種類は候補にしない（件名からの判断で、県の事実ではないため）", () => {
    const result = plan({
      existingBills: [
        existing({ publishStatus: "published", kind: "unknown" }),
      ],
      incoming: [incoming()],
    });
    expect(result).toEqual({ ...EMPTY, unchanged: 1 });
  });
});

describe("planBillImport: ページから消えた議案", () => {
  it("このページから取り込んだ議案が消えても消さず、missing に返す", () => {
    const result = plan({
      existingBills: [
        existing(),
        existing({ id: 11, number: 15 }),
        existing({ id: 12, number: 1, sourceUrl: LATER_PAGE }),
      ],
      incoming: [incoming()],
    });
    expect(result.missing).toEqual([
      { sessionId: 1, numberSeries: "governor", number: 15 },
    ]);
    expect(result.updates).toEqual([]);
  });
});
