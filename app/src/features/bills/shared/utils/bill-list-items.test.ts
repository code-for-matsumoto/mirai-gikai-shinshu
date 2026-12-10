import { describe, expect, it } from "vitest";
import { toBillListItem } from "./bill-list-items.ts";

const context = {
  sessions: new Map([[3, { kind: "regular" as const, year: 2026, month: 11 }]]),
  pendingBillIds: new Set([10]),
};

describe("toBillListItem", () => {
  it("番号・種類・結果・会期の名前を表示用にする", () => {
    expect(
      toBillListItem(
        {
          id: 10,
          sessionId: 3,
          numberSeries: "member",
          number: 2,
          title: "意見書（案）",
          kind: "opinion",
          decidedOn: "2026-12-04",
          result: "passed_as_is",
          publishStatus: "published",
          featuredAt: "2026-12-10T01:00:00Z",
        },
        context
      )
    ).toEqual({
      id: 10,
      sessionId: 3,
      sessionName: "令和8年11月定例会",
      number: "議第2号",
      title: "意見書（案）",
      kindLabel: "意見書",
      resultLabel: "原案可決（令和8年12月4日）",
      decided: true,
      publishStatus: "published",
      hasPendingCandidate: true,
      featured: true,
    });
  });

  it("議決がまだなら「審議中」にする", () => {
    const item = toBillListItem(
      {
        id: 11,
        sessionId: 3,
        numberSeries: "governor",
        number: 1,
        title: "予算案",
        kind: "budget",
        decidedOn: null,
        result: null,
        publishStatus: "draft",
      },
      context
    );
    expect(item.resultLabel).toBe("審議中");
    expect(item.hasPendingCandidate).toBe(false);
    expect(item.featured).toBe(false);
  });
});
