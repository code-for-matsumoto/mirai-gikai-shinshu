import { describe, expect, it } from "vitest";
import { FIXTURE_URLS, readFixture } from "./fixtures/read-fixture.ts";
import { parseSessionPage } from "./parse-session-page.ts";

describe("parseSessionPage", () => {
  it("令和8年11月定例会: 知事提出・議員提出の一覧と会期日程・請願・陳情・発言通告へのリンクを読む", () => {
    const result = parseSessionPage(
      readFixture("r0811-session.html"),
      FIXTURE_URLS.r0811Session
    );
    expect(result).toEqual({
      ok: true,
      value: {
        term: { kind: "regular", year: 2026, month: 11 },
        schedulePageUrl: FIXTURE_URLS.r0811Schedule,
        billListPages: [
          { kind: "governor", url: FIXTURE_URLS.r0811Governor },
          { kind: "member", url: FIXTURE_URLS.r0811Member },
        ],
        petitionListPageUrl: FIXTURE_URLS.r0811Petitions,
        questionNoticePageUrl: FIXTURE_URLS.r0811Questions,
      },
    });
  });

  it("令和8年9月定例会: 委員会提出議案の一覧も読む", () => {
    const result = parseSessionPage(
      readFixture("r0809-session.html"),
      FIXTURE_URLS.r0809Session
    );
    expect(result.ok && result.value.billListPages).toEqual([
      { kind: "governor", url: FIXTURE_URLS.r0809Governor },
      { kind: "committee", url: FIXTURE_URLS.r0809Committee },
      { kind: "member", url: FIXTURE_URLS.r0809Member },
    ]);
  });

  it("令和8年6月定例会: リンクの順とファイル名の表記ゆれ（tijiteisyutsugian）に関係なく読む", () => {
    const result = parseSessionPage(
      readFixture("r0806-session.html"),
      FIXTURE_URLS.r0806Session
    );
    expect(result.ok && result.value).toEqual({
      term: { kind: "regular", year: 2026, month: 6 },
      schedulePageUrl:
        "https://www.pref.nagano.lg.jp/gikai/giji/teireikai/houkoku/r0806/kaiki0806.html",
      billListPages: [
        { kind: "governor", url: FIXTURE_URLS.r0806Governor },
        { kind: "member", url: FIXTURE_URLS.r0806Member },
      ],
      petitionListPageUrl: FIXTURE_URLS.r0806Petitions,
      questionNoticePageUrl: FIXTURE_URLS.r0806Questions,
    });
  });

  it("議案の一覧がまだないページは、リンクなしとして返す（失敗にしない）", () => {
    const result = parseSessionPage(
      "<h1>令和9年2月定例会</h1><p>準備中です</p>",
      "https://www.pref.nagano.lg.jp/gikai/chosa/teireikai/houkoku/r902.html"
    );
    expect(result).toEqual({
      ok: true,
      value: {
        term: { kind: "regular", year: 2027, month: 2 },
        schedulePageUrl: null,
        billListPages: [],
        petitionListPageUrl: null,
        questionNoticePageUrl: null,
      },
    });
  });

  it("大見出しが会期の名前でなければ、読めなかったとして返す", () => {
    const result = parseSessionPage(
      "<h1>ページが見つかりません</h1>",
      FIXTURE_URLS.r0811Session
    );
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "heading_not_found",
        where: "ページが見つかりません",
        message: "会期のページの大見出しが「令和8年11月定例会」の形でない",
      },
    });
  });
});
