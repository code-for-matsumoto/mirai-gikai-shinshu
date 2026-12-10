import { describe, expect, it } from "vitest";
import { readFixture } from "./fixtures/read-fixture.ts";
import { parseSchedulePage } from "./parse-schedule-page.ts";

describe("parseSchedulePage", () => {
  it("令和8年11月定例会: 開会日と閉会日を読む（表に年がないので会期の年を補う）", () => {
    expect(parseSchedulePage(readFixture("r0811-schedule.html"))).toEqual({
      ok: true,
      value: {
        term: { kind: "regular", year: 2026, month: 11 },
        openedOn: "2026-11-26",
        closedOn: "2026-12-11",
      },
    });
  });

  it("令和8年9月定例会: 月をまたぐ会期を読む", () => {
    const result = parseSchedulePage(readFixture("r0809-schedule.html"));
    expect(result.ok && result.value).toEqual({
      term: { kind: "regular", year: 2026, month: 9 },
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
    });
  });

  it("会期の月より前の月の日付は、翌年とする", () => {
    const result = parseSchedulePage(
      "<h1>会期日程（令和8年11月定例会）</h1><table>" +
        "<tr><td>12月20日（月曜日）</td><td>開会</td></tr>" +
        "<tr><td>1月5日（火曜日）</td><td>採決、閉会</td></tr></table>"
    );
    expect(result.ok && result.value.closedOn).toBe("2027-01-05");
  });

  it("日付の行がある表がなければ、読めなかったとして返す", () => {
    const result = parseSchedulePage(
      "<h1>会期日程（令和8年11月定例会）</h1><p>調整中です</p>"
    );
    expect(!result.ok && result.error.kind).toBe("table_not_found");
  });

  it("閉会の行がなければ、読めなかったとして返す", () => {
    const result = parseSchedulePage(
      "<h1>会期日程（令和8年11月定例会）</h1><table>" +
        "<tr><td>11月26日（木曜日）</td><td>開会</td></tr></table>"
    );
    expect(!result.ok && result.error.kind).toBe("unreadable_row");
  });

  it("大見出しに会期の名前がなければ、読めなかったとして返す", () => {
    const result = parseSchedulePage("<h1>会期日程</h1>");
    expect(!result.ok && result.error.kind).toBe("heading_not_found");
  });
});
