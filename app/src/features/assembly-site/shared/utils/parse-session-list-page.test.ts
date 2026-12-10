import { describe, expect, it } from "vitest";
import { FIXTURE_URLS, readFixture } from "./fixtures/read-fixture.ts";
import { parseSessionListPage } from "./parse-session-list-page.ts";

describe("parseSessionListPage", () => {
  it("定例会等の状況から、会期とそのページの URL を読む", () => {
    const result = parseSessionListPage(
      readFixture("session-list.html"),
      FIXTURE_URLS.sessionList
    );
    if (!result.ok) throw new Error(result.error.message);
    const sessions = result.value;
    expect(sessions.slice(0, 4)).toEqual([
      {
        term: { kind: "regular", year: 2027, month: 2 },
        url: "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r902.html",
      },
      {
        term: { kind: "regular", year: 2026, month: 11 },
        url: FIXTURE_URLS.r0811Session,
      },
      {
        term: { kind: "regular", year: 2026, month: 9 },
        url: FIXTURE_URLS.r0809Session,
      },
      {
        term: { kind: "regular", year: 2026, month: 6 },
        url: FIXTURE_URLS.r0806Session,
      },
    ]);
    // 臨時会と元年も読む。URL の形（index.html の有無、-rinji・-ringi）は見ない。
    expect(sessions).toContainEqual({
      term: { kind: "extraordinary", year: 2026, month: 1 },
      url: "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r801-ringi/index.html",
    });
    expect(sessions).toContainEqual({
      term: { kind: "extraordinary", year: 2019, month: 5 },
      url: "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/h3105-rinji/index.html",
    });
    // 「これまでの定例会等の状況」やナビゲーションのリンクは拾わない。
    expect(sessions.every((session) => session.url.includes("/houkoku/"))).toBe(
      true
    );
  });

  it("会期のリンクが1つもなければ、読めなかったとして返す", () => {
    const result = parseSessionListPage(
      '<h1>定例会等の状況</h1><ul><li><a href="/gikai/">県議会トップ</a></li></ul>',
      FIXTURE_URLS.sessionList
    );
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.kind).toBe("links_not_found");
  });
});
