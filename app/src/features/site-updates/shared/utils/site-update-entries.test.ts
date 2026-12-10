import { describe, expect, it } from "vitest";
import type { SiteUpdate } from "../types/site-update.ts";
import {
  buildBillPublicationUpdates,
  buildBillResultUpdates,
  buildCorrectionUpdates,
  buildExplanationUpdates,
  type ExplanationEventRow,
  formatResultBreakdown,
  mergeSiteUpdates,
  selectExplanationEvents,
  toRecentUpdates,
} from "./site-update-entries.ts";

const NOVEMBER = { kind: "regular", year: 2026, month: 11 } as const;
const TAG = "tag:code4matsumoto.workers.dev,2026:mirai-gikai-shinshu/";

function event(
  overrides: Partial<ExplanationEventRow> & {
    eventId: number;
    occurredAt: string;
  }
): ExplanationEventRow {
  return {
    explanationId: 1,
    action: "published",
    level: "standard",
    headline: "見出し",
    summary: "要約",
    bill: { title: "補正予算案", numberSeries: "governor", number: 1 },
    session: NOVEMBER,
    ...overrides,
  };
}

describe("selectExplanationEvents", () => {
  it("解説ごとに、最後の「公開」と、そのあと最後の「更新」だけを残す", () => {
    const selected = selectExplanationEvents([
      event({ eventId: 1, occurredAt: "2026-12-01T00:00:00Z" }),
      event({
        eventId: 2,
        action: "updated",
        occurredAt: "2026-12-02T00:00:00Z",
      }),
      event({
        eventId: 3,
        action: "updated",
        occurredAt: "2026-12-03T00:00:00Z",
      }),
    ]);
    expect(selected.map((row) => row.eventId).sort()).toEqual([1, 3]);
  });

  it("非公開に戻してから公開し直したときは、前の公開のあいだの更新を出さない", () => {
    const selected = selectExplanationEvents([
      event({ eventId: 1, occurredAt: "2026-12-01T00:00:00Z" }),
      event({
        eventId: 2,
        action: "updated",
        occurredAt: "2026-12-02T00:00:00Z",
      }),
      event({ eventId: 4, occurredAt: "2026-12-04T00:00:00Z" }),
    ]);
    expect(selected.map((row) => row.eventId)).toEqual([4]);
  });

  it("同じ秒の公開と更新は、履歴の順で決める", () => {
    const selected = selectExplanationEvents([
      event({ eventId: 1, occurredAt: "2026-12-01T00:00:00Z" }),
      event({
        eventId: 2,
        action: "updated",
        occurredAt: "2026-12-01T00:00:00Z",
      }),
    ]);
    expect(selected.map((row) => row.eventId).sort()).toEqual([1, 2]);
  });

  it("解説が違えば、別に残す", () => {
    const selected = selectExplanationEvents([
      event({ eventId: 1, occurredAt: "2026-12-01T00:00:00Z" }),
      event({
        eventId: 2,
        explanationId: 2,
        level: "detailed",
        occurredAt: "2026-12-01T00:00:00Z",
      }),
    ]);
    expect(selected).toHaveLength(2);
  });
});

describe("buildExplanationUpdates", () => {
  it("件名・要約・パス・id を作る。id は県議会の区切りから作り、DB の id を使わない", () => {
    const [published, updated] = buildExplanationUpdates([
      event({ eventId: 10, occurredAt: "2026-12-01T00:00:00Z" }),
      event({
        eventId: 11,
        action: "updated",
        occurredAt: "2026-12-02T00:00:00Z",
      }),
    ]);
    expect(published).toEqual({
      id: `${TAG}explanation/2026-11-regular/governor-1/standard/published`,
      kind: "explanation_published",
      title: "解説（ふつう）を公開：補正予算案",
      summary: "見出し\n要約",
      path: "/sessions/2026-11-regular/bills/governor-1",
      updatedAt: "2026-12-01T00:00:00Z",
    });
    expect(updated).toMatchObject({
      id: `${TAG}explanation/2026-11-regular/governor-1/standard/updated`,
      kind: "explanation_updated",
      title: "解説（ふつう）を更新：補正予算案",
      updatedAt: "2026-12-02T00:00:00Z",
    });
  });

  it("何度更新しても、更新の id は同じ（フィードリーダーに同じ解説が並ばない）", () => {
    const first = buildExplanationUpdates([
      event({
        eventId: 1,
        action: "updated",
        occurredAt: "2026-12-02T00:00:00Z",
      }),
    ]);
    const second = buildExplanationUpdates([
      event({
        eventId: 2,
        action: "updated",
        occurredAt: "2026-12-03T00:00:00Z",
      }),
    ]);
    expect(first[0].id).toBe(second[0].id);
    expect(first[0].updatedAt).not.toBe(second[0].updatedAt);
  });
});

describe("buildBillPublicationUpdates", () => {
  it("会期と公開した日ごとに1件にする", () => {
    expect(
      buildBillPublicationUpdates([
        {
          session: NOVEMBER,
          publishedOn: "2026-11-26",
          count: 43,
          updatedAt: "2026-11-26T06:00:00Z",
        },
      ])
    ).toEqual([
      {
        id: `${TAG}bills-published/2026-11-regular/2026-11-26`,
        kind: "bills_published",
        title: "令和8年11月定例会の議案 43件を公開",
        summary: "令和8年11月定例会の議案 43件のページを公開しました。",
        path: "/sessions/2026-11-regular",
        updatedAt: "2026-11-26T06:00:00Z",
      },
    ]);
  });
});

describe("buildBillResultUpdates", () => {
  it("会期と議決日ごとに1件にし、結果ごとの件数を書く", () => {
    expect(
      buildBillResultUpdates([
        {
          session: NOVEMBER,
          decidedOn: "2026-12-11",
          updatedAt: "2026-12-11T08:30:00Z",
          results: [
            { result: "consented", count: 2 },
            { result: "passed_as_is", count: 40 },
            { result: "rejected", count: 1 },
          ],
        },
      ])
    ).toEqual([
      {
        id: `${TAG}bill-results/2026-11-regular/2026-12-11`,
        kind: "bill_results",
        title: "令和8年11月定例会 12月11日の議決結果（43件）",
        summary:
          "12月11日に議決された議案 43件の結果を載せました。原案可決 40件、同意 2件、否決 1件。",
        path: "/sessions/2026-11-regular",
        updatedAt: "2026-12-11T08:30:00Z",
      },
    ]);
  });
});

describe("formatResultBreakdown", () => {
  it("同じ件数なら、結果の並び順にする", () => {
    expect(
      formatResultBreakdown([
        { result: "rejected", count: 1 },
        { result: "passed", count: 1 },
      ])
    ).toBe("可決 1件、否決 1件");
  });
});

describe("buildCorrectionUpdates", () => {
  it("訂正の履歴のページへのリンクにする", () => {
    expect(
      buildCorrectionUpdates([
        {
          id: 7,
          pageTitle: "決算の認定について",
          summary: "結果を直しました。",
          createdAt: "2026-12-08T03:00:00Z",
        },
      ])
    ).toEqual([
      {
        id: `${TAG}correction/7`,
        kind: "correction",
        title: "訂正：決算の認定について",
        summary: "結果を直しました。",
        path: "/corrections",
        updatedAt: "2026-12-08T03:00:00Z",
      },
    ]);
  });
});

function update(id: string, updatedAt: string): SiteUpdate {
  return {
    id,
    kind: "correction",
    title: id,
    summary: "",
    path: "/corrections",
    updatedAt,
  };
}

describe("mergeSiteUpdates", () => {
  it("新しい順に並べ、limit 件までにする。同じ時刻は id の順", () => {
    const merged = mergeSiteUpdates(
      [
        [
          update("b", "2026-12-01T00:00:00Z"),
          update("d", "2026-12-03T00:00:00Z"),
        ],
        [
          update("c", "2026-12-03T00:00:00Z"),
          update("a", "2026-11-01T00:00:00Z"),
        ],
      ],
      3
    );
    expect(merged.map((item) => item.id)).toEqual(["c", "d", "b"]);
  });
});

describe("toRecentUpdates", () => {
  it("日付を日本時間にする", () => {
    expect(
      toRecentUpdates([update("a", "2026-12-10T15:30:00Z")])[0].updatedOn
    ).toBe("2026-12-11");
  });
});
