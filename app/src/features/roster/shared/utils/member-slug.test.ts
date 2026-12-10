import { describe, expect, it } from "vitest";
import { kanaToRomaji } from "./kana-to-romaji.ts";
import {
  assignMemberSlugs,
  memberIdentityKey,
  memberSlugBase,
  nameKey,
} from "./member-slug.ts";

describe("kanaToRomaji", () => {
  it("ひらがなをヘボン式に近いローマ字にする", () => {
    expect(kanaToRomaji("あおき")).toBe("aoki");
    expect(kanaToRomaji("しげと")).toBe("shigeto");
    expect(kanaToRomaji("ふじおか")).toBe("fujioka");
    expect(kanaToRomaji("ちえ")).toBe("chie");
    expect(kanaToRomaji("つづき")).toBe("tsuzuki");
  });

  it("拗音・促音・撥音・長音を扱う", () => {
    expect(kanaToRomaji("しょうじ")).toBe("shouji");
    expect(kanaToRomaji("じゅんこ")).toBe("junko");
    expect(kanaToRomaji("はっとり")).toBe("hattori");
    expect(kanaToRomaji("まっちゃ")).toBe("matcha");
    expect(kanaToRomaji("けんいち")).toBe("kenichi");
    expect(kanaToRomaji("ぐれーとむちゃ")).toBe("gureetomucha");
  });

  it("カタカナと半角カナも読む。かな以外は落とす", () => {
    expect(kanaToRomaji("アオキ")).toBe("aoki");
    expect(kanaToRomaji("ｱｵｷ")).toBe("aoki");
    expect(kanaToRomaji("あ 1お")).toBe("ao");
  });
});

describe("nameKey・memberIdentityKey", () => {
  it("空白を除き、NFKC で正規化する", () => {
    expect(nameKey("青木　崇")).toBe("青木崇");
    expect(nameKey("青木 崇")).toBe("青木崇");
    expect(
      memberIdentityKey({
        familyName: "青木",
        givenName: "崇",
        familyNameKana: "あおき",
        givenNameKana: "たかし",
      })
    ).toBe("青木崇|あおきたかし");
    expect(
      memberIdentityKey({
        familyName: "グレート無茶",
        givenName: null,
        familyNameKana: "ぐれーとむちゃ",
        givenNameKana: null,
      })
    ).toBe("グレート無茶|ぐれーとむちゃ");
  });
});

describe("memberSlugBase", () => {
  it("「姓-名」のローマ字。名がなければ姓だけ", () => {
    expect(
      memberSlugBase({ familyNameKana: "あおき", givenNameKana: "たかし" })
    ).toBe("aoki-takashi");
    expect(
      memberSlugBase({ familyNameKana: "ぐれーとむちゃ", givenNameKana: null })
    ).toBe("gureetomucha");
  });

  it("ローマ字にできなければ member", () => {
    expect(memberSlugBase({ familyNameKana: "?", givenNameKana: null })).toBe(
      "member"
    );
  });
});

describe("assignMemberSlugs", () => {
  const member = (identityKey: string, family: string, given: string) => ({
    identityKey,
    familyNameKana: family,
    givenNameKana: given,
  });

  it("同じ読みの別の人には、後から出た人に -2・-3 を付ける", () => {
    expect(
      assignMemberSlugs(
        [
          member("小林陽子|こばやしようこ", "こばやし", "ようこ"),
          member("小林洋子|こばやしようこ", "こばやし", "ようこ"),
          member("小林葉子|こばやしようこ", "こばやし", "ようこ"),
        ],
        []
      ).map((entry) => entry.slug)
    ).toEqual(["kobayashi-youko", "kobayashi-youko-2", "kobayashi-youko-3"]);
  });

  it("前の版の slug を引き継ぎ、前の版の人が使った slug を新しい人に使わない", () => {
    const known = [
      // 前の版にいて、今回もいる人（-2 を引き継ぐ）。
      { identityKey: "小林洋子|こばやしようこ", slug: "kobayashi-youko-2" },
      // 前の版にいて、今回はいない人（slug は空けておく）。
      { identityKey: "小林葉子|こばやしようこ", slug: "kobayashi-youko" },
    ];
    expect(
      assignMemberSlugs(
        [
          member("小林陽子|こばやしようこ", "こばやし", "ようこ"),
          member("小林洋子|こばやしようこ", "こばやし", "ようこ"),
        ],
        known
      ).map((entry) => entry.slug)
    ).toEqual(["kobayashi-youko-3", "kobayashi-youko-2"]);
  });

  it("氏名が変わると、別の人として新しい slug になる", () => {
    expect(
      assignMemberSlugs(
        [member("山田花子|やまだはなこ", "やまだ", "はなこ")],
        [{ identityKey: "佐藤花子|さとうはなこ", slug: "satou-hanako" }]
      )[0].slug
    ).toBe("yamada-hanako");
  });
});
