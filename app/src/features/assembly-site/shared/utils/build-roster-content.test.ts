import { describe, expect, it } from "vitest";
import type {
  CommitteeRosterPage,
  DistrictRosterPage,
  FactionRosterPage,
} from "../types/roster-pages.ts";
import type { ParseResult } from "../types/parse-result.ts";
import {
  buildRosterContent,
  classifyCommittee,
} from "./build-roster-content.ts";
import { FIXTURE_URLS, readFixture } from "./fixtures/read-fixture.ts";
import { parseCommitteeRosterPage } from "./parse-committee-roster-page.ts";
import { parseDistrictRosterPage } from "./parse-district-roster-page.ts";
import { parseFactionRosterPage } from "./parse-faction-roster-page.ts";

function unwrap<T>(result: ParseResult<T>): T {
  if (!result.ok) {
    throw new Error(`${result.error.kind}: ${result.error.where}`);
  }
  return result.value;
}

describe("classifyCommittee", () => {
  it("議会運営委員会・特別委員会・常任委員会を見分ける", () => {
    expect(classifyCommittee("議会運営委員会")).toBe("steering");
    expect(classifyCommittee("決算特別委員会")).toBe("special");
    expect(classifyCommittee("環境文教委員会")).toBe("standing");
  });
});

describe("buildRosterContent: 実物の名簿", () => {
  const pages = {
    faction: unwrap(parseFactionRosterPage(readFixture("faction-roster.html"))),
    district: unwrap(
      parseDistrictRosterPage(
        readFixture("district-roster.html"),
        FIXTURE_URLS.districtRoster
      )
    ),
    committee: unwrap(
      parseCommitteeRosterPage(readFixture("committee-roster.html"))
    ),
  };
  const { content, warnings } = buildRosterContent(pages, []);

  it("3つの名簿が食い違わず、57人すべてに会派が付く", () => {
    expect(warnings).toEqual([]);
    expect(content.members).toHaveLength(57);
    expect(content.members.every((member) => member.factionName)).toBe(true);
    expect(content.factions).toHaveLength(6);
    expect(content.districts).toHaveLength(23);
    expect(content.committees).toHaveLength(9);
    expect(content.factionAsOf).toBe("2026-08-12");
    expect(content.termStartOn).toBe("2023-04-30");
    expect(content.termEndOn).toBe("2027-04-29");
  });

  it("会派の略称と種別を付ける", () => {
    expect(content.factions[0]).toEqual({
      name: "自由民主党県議団",
      shortName: "自民党",
      kind: "faction",
      listedCount: 24,
    });
    expect(content.factions[5]).toMatchObject({
      name: "無所属",
      kind: "independent",
    });
  });

  it("議員に、選挙区・会派・会派の役職・slug を付ける", () => {
    expect(
      content.members.find((member) => member.familyName === "埋橋")
    ).toEqual({
      identityKey: "埋橋茂人|うずはししげと",
      slug: "uzuhashi-shigeto",
      familyName: "埋橋",
      givenName: "茂人",
      familyNameKana: "うずはし",
      givenNameKana: "しげと",
      districtSlug: "naganosi",
      factionName: "改革信州",
      factionRole: "政策審議会長",
      profileUrl:
        "https://www.pref.nagano.lg.jp/gikai/gikai/giin/senkyoku/nagano/uzuhashi2.html",
    });
    expect(
      content.members.find((member) => member.familyName === "グレート無茶")
    ).toMatchObject({ slug: "gureetomucha", factionName: "新政策議員団" });
  });

  it("委員会の委員を、議員の鍵と役職で持つ", () => {
    const steering = content.committees.find(
      (committee) => committee.kind === "steering"
    );
    expect(steering?.members[0]).toEqual({
      identityKey: "竹内正美|たけうちまさみ",
      role: "chair",
    });
    expect(content.committees.map((committee) => committee.kind)).toEqual([
      "standing",
      "standing",
      "standing",
      "standing",
      "standing",
      "standing",
      "steering",
      "special",
      "special",
    ]);
  });

  it("前の版の slug を引き継ぐ", () => {
    const rebuilt = buildRosterContent(pages, [
      { identityKey: "埋橋茂人|うずはししげと", slug: "uzuhashi-shigeto-2" },
    ]);
    expect(
      rebuilt.content.members.find((member) => member.familyName === "埋橋")
        ?.slug
    ).toBe("uzuhashi-shigeto-2");
  });
});

describe("buildRosterContent: 名簿どうしの食い違い", () => {
  const faction: FactionRosterPage = {
    asOf: "2026-08-12",
    factions: [
      {
        name: "架空会派",
        listedCount: 3,
        members: [
          { name: "山川 一郎", role: "団長" },
          { name: "海野 花子", role: null },
        ],
      },
      {
        name: "無所属",
        listedCount: 1,
        members: [{ name: "谷 次郎", role: null }],
      },
    ],
  };
  const district: DistrictRosterPage = {
    updatedOn: "2026-09-02",
    term: null,
    factionShortNames: [
      { shortName: "架空", name: "架空会派" },
      { shortName: "無所属", name: "無所属" },
    ],
    districts: [
      {
        slug: "a",
        name: "甲市",
        seats: 3,
        members: [
          {
            familyName: "山川",
            givenName: "一郎",
            familyNameKana: "やまかわ",
            givenNameKana: "いちろう",
            factionShortName: "無所属",
            profileUrl: null,
          },
          {
            familyName: "海野",
            givenName: "花子",
            familyNameKana: "うみの",
            givenNameKana: "はなこ",
            factionShortName: "架空",
            profileUrl: null,
          },
        ],
      },
      {
        slug: "b",
        name: "乙町",
        seats: 1,
        members: [
          {
            familyName: "森",
            givenName: "三郎",
            familyNameKana: "もり",
            givenNameKana: "さぶろう",
            factionShortName: null,
            profileUrl: null,
          },
        ],
      },
    ],
  };
  const committee: CommitteeRosterPage = {
    updatedOn: "2026-09-03",
    committees: [
      {
        name: "架空委員会",
        seats: 4,
        vacancies: 0,
        members: [
          { name: "山川 一郎", role: "chair" },
          { name: "山川 一郎", role: "member" },
          { name: "空木 四郎", role: "member" },
        ],
      },
    ],
  };

  it("止めずに、確かめてほしいことを warnings に残す", () => {
    const { content, warnings } = buildRosterContent(
      { faction, district, committee },
      []
    );
    expect(warnings).toEqual([
      "党派別議員名簿の「架空会派」は3人と書かれているが、表には2人が載っている。",
      "選挙区「甲市」は定数3に対し、2人が載っている（欠員の可能性）。",
      "党派別議員名簿の「谷 次郎」（無所属）が、選挙区別議員名簿に見つからない。",
      "「山川 一郎」の会派が、党派別議員名簿（架空会派）と選挙区別議員名簿（無所属）で違う。党派別議員名簿のほうを使った。",
      "「森 三郎」の会派が、党派別議員名簿に見つからない。",
      "「山川 一郎」が、架空委員会の名簿に2回載っている。",
      "委員会別議員名簿の「空木 四郎」（架空委員会）が、選挙区別議員名簿に見つからない。",
      "架空委員会は定数4に対し、委員3人・欠員0と書かれている。",
    ]);
    expect(content.members.map((member) => member.factionName)).toEqual([
      "架空会派",
      "架空会派",
      null,
    ]);
    expect(content.committees[0].members).toHaveLength(1);
  });

  it("同じ氏名が2人いたら、所属を結びつけない", () => {
    const twin = structuredClone(district);
    twin.districts[1].members[0] = {
      ...twin.districts[0].members[1],
      familyNameKana: "かいの",
    };
    const { content, warnings } = buildRosterContent(
      { faction, district: twin, committee: { ...committee, committees: [] } },
      []
    );
    expect(warnings).toContain(
      "選挙区別議員名簿に、同じ氏名「海野 花子」が2人以上いる。会派と委員会の所属を結びつけられない。"
    );
    expect(
      content.members
        .filter((member) => member.familyName === "海野")
        .map((member) => [member.factionName, member.slug])
    ).toEqual([
      [null, "umino-hanako"],
      [null, "kaino-hanako"],
    ]);
  });
});
