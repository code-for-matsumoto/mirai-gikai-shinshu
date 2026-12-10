import { describe, expect, it } from "vitest";
import { memberIdentityKey } from "#src/features/roster/shared/utils/member-slug.ts";
import {
  createSpeakerResolver,
  type RosterMemberForLink,
  speakerKey,
  suggestMembers,
} from "./speaker-links.ts";

const MIHON: RosterMemberForLink = {
  identityKey: memberIdentityKey({
    familyName: "見本",
    givenName: "太郎",
    familyNameKana: "みほん",
    givenNameKana: "たろう",
  }),
  slug: "mihon-tarou",
  name: "見本 太郎",
  kana: "みほん たろう",
};

const REIYAMA: RosterMemberForLink = {
  identityKey: "例山花子|れいやまはなこ",
  slug: "reiyama-hanako",
  name: "例山 花子",
  kana: "れいやま はなこ",
};

describe("speakerKey", () => {
  it("名簿の議員の identity_key と同じ鍵になる（空白・全角の違いを無視する）", () => {
    expect(speakerKey("見本　太郎", "みほん たろう")).toBe(MIHON.identityKey);
  });
});

describe("createSpeakerResolver", () => {
  const resolve = createSpeakerResolver({
    rosterMembers: [MIHON, REIYAMA],
    decisions: [
      {
        speakerKey: speakerKey("見本 太朗", "みほん たろう"),
        memberSlug: "mihon-tarou",
        memberLink: "manual",
      },
      {
        speakerKey: speakerKey("元議員 一郎", "もとぎいん いちろう"),
        memberSlug: null,
        memberLink: "unlinked",
      },
      {
        speakerKey: speakerKey("退任 次郎", "たいにん じろう"),
        memberSlug: "tainin-jirou",
        memberLink: "manual",
      },
    ],
  });

  it("名簿に同じ氏名とふりがなの議員がいれば、その議員に結びつける", () => {
    expect(resolve(speakerKey("見本 太郎", "みほん たろう"))).toEqual({
      memberSlug: "mihon-tarou",
      memberLink: "roster",
    });
  });

  it("名簿にない表記は、前に管理者が選んだ議員を使う", () => {
    expect(resolve(speakerKey("見本 太朗", "みほん たろう"))).toEqual({
      memberSlug: "mihon-tarou",
      memberLink: "manual",
    });
  });

  it("前に「結びつけない」とした表記は、結びつけない", () => {
    expect(resolve(speakerKey("元議員 一郎", "もとぎいん いちろう"))).toEqual({
      memberSlug: null,
      memberLink: "unlinked",
    });
  });

  it("前に選んだ議員が、いまの名簿にいなければ、確認待ちにする", () => {
    expect(resolve(speakerKey("退任 次郎", "たいにん じろう"))).toEqual({
      memberSlug: null,
      memberLink: "pending",
    });
  });

  it("名簿にも前の決めごとにもなければ、確認待ちにする（似た名前に結びつけない）", () => {
    expect(resolve(speakerKey("例山 華子", "れいやま はなこ"))).toEqual({
      memberSlug: null,
      memberLink: "pending",
    });
  });
});

describe("suggestMembers", () => {
  it("氏名かふりがなが同じ議員を、候補として返す", () => {
    expect(
      suggestMembers(
        { speakerName: "例山 華子", speakerKana: "れいやま はなこ" },
        [MIHON, REIYAMA]
      )
    ).toEqual([REIYAMA]);
    expect(
      suggestMembers(
        { speakerName: "見本　太郎", speakerKana: "みもと たろう" },
        [MIHON, REIYAMA]
      )
    ).toEqual([MIHON]);
  });

  it("どちらも違えば、候補はない", () => {
    expect(
      suggestMembers(
        { speakerName: "架空 三郎", speakerKana: "かくう さぶろう" },
        [MIHON, REIYAMA]
      )
    ).toEqual([]);
  });
});
