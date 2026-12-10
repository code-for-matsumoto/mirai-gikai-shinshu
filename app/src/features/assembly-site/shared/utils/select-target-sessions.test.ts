import { describe, expect, it } from "vitest";
import type { ListedSession } from "../types/assembly-site-pages.ts";
import {
  addDays,
  selectTargetSessions,
  toJapanDate,
} from "./select-target-sessions.ts";

function listed(year: number, month: number): ListedSession {
  return {
    term: { kind: "regular", year, month },
    url: `https://example.test/${year}-${month}.html`,
  };
}

const LISTED = [
  listed(2027, 2),
  listed(2026, 11),
  listed(2026, 9),
  listed(2026, 6),
  listed(2026, 2),
];

function terms(sessions: ListedSession[]): string[] {
  return sessions.map(({ term }) => `${term.year}-${term.month}`);
}

describe("addDays", () => {
  it("月と年をまたいで日数を足す", () => {
    expect(addDays("2026-12-11", 60)).toBe("2027-02-09");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("selectTargetSessions", () => {
  it("初回（DB が空）は、会期の月から120日以内の会期だけを、新しい順に選ぶ", () => {
    const result = selectTargetSessions({
      listed: LISTED,
      known: [],
      today: "2026-12-10",
    });
    expect(terms(result)).toEqual(["2027-2", "2026-11", "2026-9"]);
  });

  it("閉会日が分かっている会期は、閉会から60日以内だけを選ぶ", () => {
    const known = [
      {
        kind: "regular" as const,
        year: 2026,
        month: 11,
        closedOn: "2026-12-11",
      },
      {
        kind: "regular" as const,
        year: 2026,
        month: 9,
        closedOn: "2026-10-14",
      },
    ];
    expect(
      terms(
        selectTargetSessions({ listed: LISTED, known, today: "2026-12-13" })
      )
    ).toEqual(["2027-2", "2026-11", "2026-9"]);
    expect(
      terms(
        selectTargetSessions({ listed: LISTED, known, today: "2026-12-14" })
      )
    ).toEqual(["2027-2", "2026-11"]);
  });

  it("会期を指定したときは、日付に関係なくその会期だけを選ぶ", () => {
    const result = selectTargetSessions({
      listed: LISTED,
      known: [],
      today: "2026-12-10",
      terms: [
        { kind: "regular", year: 2026, month: 6 },
        { kind: "regular", year: 2026, month: 11 },
      ],
    });
    expect(terms(result)).toEqual(["2026-11", "2026-6"]);
  });

  it("選ぶ会期の数に上限がある", () => {
    const result = selectTargetSessions({
      listed: LISTED,
      known: [],
      today: "2026-12-10",
      maxSessions: 2,
    });
    expect(terms(result)).toEqual(["2027-2", "2026-11"]);
  });
});

describe("toJapanDate", () => {
  it("UTC の時刻を、日本時間の日付にする", () => {
    expect(toJapanDate(new Date("2026-12-10T14:59:59Z"))).toBe("2026-12-10");
    expect(toJapanDate(new Date("2026-12-10T15:00:00Z"))).toBe("2026-12-11");
  });
});
