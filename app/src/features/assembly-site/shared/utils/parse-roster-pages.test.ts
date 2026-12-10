import { describe, expect, it } from "vitest";
import type { ParseResult } from "../types/parse-result.ts";
import { FIXTURE_URLS, readFixture } from "./fixtures/read-fixture.ts";
import { parseCommitteeRosterPage } from "./parse-committee-roster-page.ts";
import { parseDistrictRosterPage } from "./parse-district-roster-page.ts";
import { parseFactionRosterPage } from "./parse-faction-roster-page.ts";
import { parseRosterIndexPage } from "./parse-roster-index-page.ts";

function unwrap<T>(result: ParseResult<T>): T {
  if (!result.ok) {
    throw new Error(`${result.error.kind}: ${result.error.where}`);
  }
  return result.value;
}

function page(body: string): string {
  return `<html><body><div id="tmp_contents">${body}</div></body></html>`;
}

const SITE = "https://www.pref.nagano.lg.jp";

describe("parseRosterIndexPage", () => {
  it("リンクの文字で、3つの名簿の URL を読む", () => {
    expect(
      unwrap(
        parseRosterIndexPage(
          readFixture("roster-index.html"),
          FIXTURE_URLS.rosterIndex
        )
      )
    ).toEqual({
      factionRosterUrl: `${SITE}/gikai/gikai/giin/toha.html`,
      districtRosterUrl: `${SITE}/gikai/gikai/giin/senkyoku/index.html`,
      committeeRosterUrl: `${SITE}/gikai/giji/giin/iinkai.html`,
    });
  });

  it("どれかのリンクがなければ、読めないとする", () => {
    const result = parseRosterIndexPage(
      page(
        '<a href="toha.html">党派別議員名簿</a><a href="senkyoku/index.html">選挙区別議員名簿</a>'
      ),
      FIXTURE_URLS.rosterIndex
    );
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "links_not_found", where: "委員会別議員名簿" },
    });
  });
});

describe("parseFactionRosterPage", () => {
  const roster = unwrap(
    parseFactionRosterPage(readFixture("faction-roster.html"))
  );

  it("時点と、会派ごとの人数・議員を読む", () => {
    expect(roster.asOf).toBe("2026-08-12");
    expect(
      roster.factions.map((faction) => [
        faction.name,
        faction.listedCount,
        faction.members.length,
      ])
    ).toEqual([
      ["自由民主党県議団", 24, 24],
      ["改革信州", 13, 13],
      ["新政策議員団", 7, 7],
      ["日本共産党県議団", 6, 6],
      ["公明党長野県議団", 5, 5],
      ["無所属", 2, 2],
    ]);
  });

  it("役職を読む。2行の役職は「・」でつなぎ、役職のない議員は null", () => {
    const [liberal] = roster.factions;
    expect(liberal.members[0]).toEqual({ name: "服部 宏昭", role: "顧問" });
    expect(liberal.members).toContainEqual({
      name: "堀内 孝人",
      role: "副幹事長・第一部会長",
    });
    expect(liberal.members).toContainEqual({ name: "青木 崇", role: null });
    const independent = roster.factions[5];
    expect(independent.members).toEqual([
      { name: "宮澤 敏文", role: null },
      { name: "小林 君男", role: null },
    ]);
  });

  it("時点がなければ、読めないとする", () => {
    const result = parseFactionRosterPage(
      page("<table><tr><td>改革信州（1人）</td></tr></table>")
    );
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "heading_not_found" },
    });
  });

  it("会派の表がなければ、読めないとする", () => {
    const result = parseFactionRosterPage(
      page("<p>令和8年8月12日現在</p><table><tr><td>氏名</td></tr></table>")
    );
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "table_not_found" },
    });
  });
});

describe("parseDistrictRosterPage", () => {
  const roster = unwrap(
    parseDistrictRosterPage(
      readFixture("district-roster.html"),
      FIXTURE_URLS.districtRoster
    )
  );
  const members = roster.districts.flatMap((district) => district.members);

  it("更新日・任期・23の選挙区と57人を読む", () => {
    expect(roster.updatedOn).toBe("2026-09-02");
    expect(roster.term).toEqual({
      startOn: "2023-04-30",
      endOn: "2027-04-29",
    });
    expect(roster.districts).toHaveLength(23);
    expect(members).toHaveLength(57);
    for (const district of roster.districts) {
      expect(district.members).toHaveLength(district.seats);
    }
  });

  it("選挙区の slug は、ページの中の目次のアンカーから作る", () => {
    expect(
      roster.districts
        .slice(0, 3)
        .map(({ slug, name, seats }) => ({ slug, name, seats }))
    ).toEqual([
      { slug: "naganosi", name: "長野市・上水内郡", seats: 11 },
      { slug: "matsumoto", name: "松本市・東筑摩郡", seats: 7 },
      { slug: "ueda", name: "上田市・小県郡", seats: 4 },
    ]);
  });

  it("氏名・ふりがなを姓と名に分け、所属党派の略称と、県のページの URL を読む", () => {
    expect(roster.districts[0].members[0]).toEqual({
      familyName: "埋橋",
      givenName: "茂人",
      familyNameKana: "うずはし",
      givenNameKana: "しげと",
      factionShortName: "改革信",
      profileUrl: `${SITE}/gikai/gikai/giin/senkyoku/nagano/uzuhashi2.html`,
    });
  });

  it("姓と名を分けられない氏名は、全体を姓にする", () => {
    expect(members).toContainEqual(
      expect.objectContaining({
        familyName: "グレート無茶",
        givenName: null,
        familyNameKana: "ぐれーとむちゃ",
        givenNameKana: null,
        factionShortName: "新政団",
      })
    );
  });

  it("所属党派のセルが次の行にずれている行も読む", () => {
    expect(members).toContainEqual(
      expect.objectContaining({
        familyName: "依田",
        givenName: "明善",
        factionShortName: "自民党",
      })
    );
  });

  it("所属党派の略称の凡例を読む", () => {
    expect(roster.factionShortNames).toEqual([
      { shortName: "自民党", name: "自由民主党県議団" },
      { shortName: "改革信", name: "改革信州" },
      { shortName: "新政団", name: "新政策議員団" },
      { shortName: "共産党", name: "日本共産党県議団" },
      { shortName: "公明党", name: "公明党長野県議団" },
      { shortName: "無所属", name: "無所属" },
    ]);
  });

  it("連絡先の列は読まない", () => {
    expect(JSON.stringify(roster)).not.toMatch(/\d{3}-\d{4}|番地|丁目/);
  });

  it("名簿の表がなければ、読めないとする", () => {
    const result = parseDistrictRosterPage(
      page("<table><tr><th>氏名</th></tr></table>"),
      FIXTURE_URLS.districtRoster
    );
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "table_not_found" },
    });
  });
});

describe("parseCommitteeRosterPage", () => {
  const roster = unwrap(
    parseCommitteeRosterPage(readFixture("committee-roster.html"))
  );

  it("更新日と、9つの委員会の定数・欠員・委員を読む", () => {
    expect(roster.updatedOn).toBe("2026-09-03");
    expect(
      roster.committees.map((committee) => [
        committee.name,
        committee.seats,
        committee.vacancies,
        committee.members.length,
      ])
    ).toEqual([
      ["総務企画警察委員会", 10, 0, 10],
      ["県民文化健康福祉委員会", 10, 1, 9],
      ["産業観光企業委員会", 9, 0, 9],
      ["農政林務委員会", 9, 0, 9],
      ["危機管理建設委員会", 10, 1, 9],
      ["環境文教委員会", 9, 0, 9],
      ["議会運営委員会", 11, 0, 11],
      ["少子化・人口減少対策調査特別委員会", 12, 0, 12],
      ["決算特別委員会", 12, 0, 12],
    ]);
  });

  it("委員長・副委員長・委員を読む。「、」の抜けた氏名も分ける", () => {
    const industry = roster.committees[2];
    expect(industry.members.slice(0, 5)).toEqual([
      { name: "山田 英喜", role: "chair" },
      { name: "丸山 寿子", role: "vice_chair" },
      { name: "風間 辰一", role: "member" },
      { name: "小池 清", role: "member" },
      { name: "大畑 俊隆", role: "member" },
    ]);
  });

  it("委員会の見出しがなければ、読めないとする", () => {
    expect(parseCommitteeRosterPage(page("<h2>名簿</h2>"))).toMatchObject({
      ok: false,
      error: { kind: "heading_not_found" },
    });
  });

  it("見出しの下に表がなければ、読めないとする", () => {
    expect(
      parseCommitteeRosterPage(page("<h2>総務企画警察委員会（定数10）</h2>"))
    ).toMatchObject({ ok: false, error: { kind: "table_not_found" } });
  });
});
