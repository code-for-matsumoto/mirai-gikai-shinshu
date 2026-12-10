import { describe, expect, it } from "vitest";
import { buildSampleRosterContent } from "../../../../../db/seed/sample-roster.ts";
import {
  districtAnchor,
  districtHref,
  getPublicRosterPaths,
  memberHref,
} from "./public-roster-paths.ts";
import { formatMemberKana, formatMemberName } from "./roster-labels.ts";
import {
  toCommitteeGroups,
  toDistrictViews,
  toFactionHistory,
  toFactionViews,
  toMemberDetailView,
} from "./roster-views.ts";

const content = buildSampleRosterContent();

describe("formatMemberName・formatMemberKana", () => {
  it("姓と名を空白でつなぐ。名がなければ姓だけ", () => {
    expect(formatMemberName({ familyName: "見本", givenName: "太郎" })).toBe(
      "見本 太郎"
    );
    expect(
      formatMemberKana({
        familyNameKana: "ぐれーとむちゃ",
        givenNameKana: null,
      })
    ).toBe("ぐれーとむちゃ");
  });
});

describe("toFactionViews", () => {
  it("党派別議員名簿の順に、議員を五十音順で並べ、役職と選挙区を付ける", () => {
    expect(
      toFactionViews(content).map((faction) => ({
        name: faction.name,
        kind: faction.kind,
        listedCount: faction.listedCount,
        members: faction.members.map((member) => [
          member.name,
          member.role,
          member.districtName,
        ]),
      }))
    ).toEqual([
      {
        name: "見本の会",
        kind: "faction",
        listedCount: 3,
        members: [
          ["試田 一郎", null, "長野市・上水内郡"],
          ["見本 太郎", "団長", "長野市・上水内郡"],
          ["模擬 三郎", "幹事長", "木曽郡"],
        ],
      },
      {
        name: "例示クラブ",
        kind: "faction",
        listedCount: 2,
        members: [
          ["仮野 みどり", null, "松本市・東筑摩郡"],
          ["例山 花子", "代表", "長野市・上水内郡"],
        ],
      },
      {
        name: "無所属",
        kind: "independent",
        listedCount: 1,
        members: [["架空 次郎", null, "松本市・東筑摩郡"]],
      },
    ]);
  });
});

describe("toDistrictViews", () => {
  it("選挙区ごとに、名簿の順で議員と会派を並べる", () => {
    const [nagano, matsumoto] = toDistrictViews(content);
    expect(nagano).toMatchObject({
      slug: "naganosi",
      name: "長野市・上水内郡",
      seats: 4,
    });
    expect(nagano.members.map((member) => member.slug)).toEqual([
      "mihon-tarou",
      "reiyama-hanako",
      "tameshida-ichirou",
    ]);
    expect(matsumoto.members[1]).toEqual({
      slug: "kakuu-jirou",
      name: "架空 次郎",
      kana: "かくう じろう",
      factionLabel: "無所属",
    });
  });
});

describe("toCommitteeGroups", () => {
  it("常任委員会・議会運営委員会・特別委員会の順に、委員長・副委員長・委員を分ける", () => {
    const groups = toCommitteeGroups(content);
    expect(groups.map((group) => group.label)).toEqual([
      "常任委員会",
      "議会運営委員会",
      "特別委員会",
    ]);
    const [general] = groups[0].committees;
    expect(general.name).toBe("総務企画警察委員会");
    expect(general.chair.map((member) => member.name)).toEqual(["模擬 三郎"]);
    expect(general.viceChair.map((member) => member.name)).toEqual([
      "仮野 みどり",
    ]);
    expect(general.members.map((member) => member.name)).toEqual([
      "見本 太郎",
      "架空 次郎",
    ]);
    expect(groups[1].committees[0]).toMatchObject({ seats: 3, vacancies: 1 });
  });

  it("委員会がない種別は出さない", () => {
    expect(
      toCommitteeGroups({
        ...content,
        committees: content.committees.filter(
          (committee) => committee.kind === "standing"
        ),
      }).map((group) => group.kind)
    ).toEqual(["standing"]);
  });
});

describe("toMemberDetailView", () => {
  it("選挙区・会派・委員会の所属をまとめる", () => {
    expect(toMemberDetailView(content, "reiyama-hanako")).toEqual({
      slug: "reiyama-hanako",
      name: "例山 花子",
      kana: "れいやま はなこ",
      district: { slug: "naganosi", name: "長野市・上水内郡" },
      faction: { name: "例示クラブ", shortName: "例示ク", role: "代表" },
      committees: [
        {
          name: "議会運営委員会",
          kindLabel: "議会運営委員会",
          roleLabel: "副委員長",
        },
        {
          name: "決算特別委員会",
          kindLabel: "特別委員会",
          roleLabel: "副委員長",
        },
      ],
      profileUrl: null,
    });
  });

  it("その版にいなければ null", () => {
    expect(toMemberDetailView(content, "nobody")).toBeNull();
  });
});

describe("toFactionHistory", () => {
  it("時点の古い順に並べ、続けて同じ会派だったところをまとめる", () => {
    expect(
      toFactionHistory([
        { factionAsOf: "2026-08-12", factionName: "B会" },
        { factionAsOf: "2025-04-01", factionName: "A会" },
        { factionAsOf: "2025-10-01", factionName: "A会" },
        { factionAsOf: "2026-12-01", factionName: "B会" },
      ])
    ).toEqual([
      { firstAsOf: "2025-04-01", lastAsOf: "2025-10-01", factionName: "A会" },
      { firstAsOf: "2026-08-12", lastAsOf: "2026-12-01", factionName: "B会" },
    ]);
  });
});

describe("public-roster-paths", () => {
  it("議員のページと、選挙区の位置の URL", () => {
    expect(memberHref("aoki-takashi")).toBe("/members/aoki-takashi");
    expect(districtAnchor("naganosi")).toBe("district-naganosi");
    expect(districtHref("naganosi")).toBe("/members#district-naganosi");
  });

  it("キャッシュを消す URL は、一覧と、重ならない議員のページ", () => {
    expect(getPublicRosterPaths(["a", "b", "a"])).toEqual([
      "/members",
      "/factions",
      "/committees",
      "/members/a",
      "/members/b",
    ]);
  });
});
