import { describe, expect, it } from "vitest";
import { toRosterContent } from "./roster-rows.ts";

describe("toRosterContent", () => {
  it("id でつないだ行を、選挙区の slug・会派の名前・議員の鍵でつないだ形にする", () => {
    expect(
      toRosterContent({
        snapshot: {
          factionAsOf: "2026-08-12",
          termStartOn: null,
          termEndOn: null,
        },
        districts: [{ id: 10, slug: "kiso", name: "木曽郡", seats: 1 }],
        factions: [
          {
            id: 20,
            name: "見本の会",
            shortName: null,
            kind: "faction",
            listedCount: 1,
          },
        ],
        members: [
          {
            id: 30,
            identityKey: "模擬三郎|もぎさぶろう",
            slug: "mogi-saburou",
            familyName: "模擬",
            givenName: "三郎",
            familyNameKana: "もぎ",
            givenNameKana: "さぶろう",
            districtId: 10,
            factionId: 20,
            factionRole: "幹事長",
            profileUrl: null,
          },
          {
            id: 31,
            identityKey: "架空次郎|かくうじろう",
            slug: "kakuu-jirou",
            familyName: "架空",
            givenName: "次郎",
            familyNameKana: "かくう",
            givenNameKana: "じろう",
            districtId: 10,
            factionId: null,
            factionRole: null,
            profileUrl: null,
          },
        ],
        committees: [
          {
            id: 40,
            name: "決算特別委員会",
            kind: "special",
            seats: 2,
            vacancies: 0,
          },
        ],
        seats: [
          { committeeId: 40, memberId: 31, role: "chair" },
          { committeeId: 40, memberId: 30, role: "member" },
        ],
      })
    ).toEqual({
      factionAsOf: "2026-08-12",
      termStartOn: null,
      termEndOn: null,
      factions: [
        { name: "見本の会", shortName: null, kind: "faction", listedCount: 1 },
      ],
      districts: [{ slug: "kiso", name: "木曽郡", seats: 1 }],
      members: [
        {
          identityKey: "模擬三郎|もぎさぶろう",
          slug: "mogi-saburou",
          familyName: "模擬",
          givenName: "三郎",
          familyNameKana: "もぎ",
          givenNameKana: "さぶろう",
          districtSlug: "kiso",
          factionName: "見本の会",
          factionRole: "幹事長",
          profileUrl: null,
        },
        {
          identityKey: "架空次郎|かくうじろう",
          slug: "kakuu-jirou",
          familyName: "架空",
          givenName: "次郎",
          familyNameKana: "かくう",
          givenNameKana: "じろう",
          districtSlug: "kiso",
          factionName: null,
          factionRole: null,
          profileUrl: null,
        },
      ],
      committees: [
        {
          name: "決算特別委員会",
          kind: "special",
          seats: 2,
          vacancies: 0,
          members: [
            { identityKey: "架空次郎|かくうじろう", role: "chair" },
            { identityKey: "模擬三郎|もぎさぶろう", role: "member" },
          ],
        },
      ],
    });
  });
});
