import { describe, expect, it } from "vitest";
import {
  buildSampleRosterContent,
  E2E_DRAFT_MEMBER,
} from "../../../../../db/seed/sample-roster.ts";
import { diffRoster } from "./diff-roster.ts";

const before = buildSampleRosterContent();

describe("diffRoster", () => {
  it("まだ公開した版がなければ、件数だけを出す", () => {
    expect(diffRoster(null, before)).toEqual([
      {
        title: "はじめての公開",
        lines: ["会派3（無所属を含む）・選挙区3・議員6人・委員会3"],
      },
    ]);
  });

  it("同じ中身なら、違いはない", () => {
    expect(diffRoster(before, structuredClone(before))).toEqual([]);
  });

  it("議員が加わると、議員と会派の人数の違いを出す", () => {
    const after = buildSampleRosterContent([E2E_DRAFT_MEMBER]);
    expect(diffRoster(before, after)).toEqual([
      { title: "名簿に加わった議員", lines: ["新見 四郎（長野市・上水内郡）"] },
      { title: "会派", lines: ["例示クラブ: 2人 → 3人"] },
    ]);
  });

  it("時点・所属・役職・選挙区・委員会の違いを、見出しごとに並べる", () => {
    const after = structuredClone(before);
    after.factionAsOf = "2026-11-01";
    // 見本 太郎が会派を移り、役職がなくなる。
    after.members[0].factionName = "例示クラブ";
    after.members[0].factionRole = null;
    // 架空 次郎が名簿から外れる。
    after.members = after.members.filter(
      (member) => member.familyName !== "架空"
    );
    after.factions[0].listedCount = 2;
    after.factions[1].listedCount = 3;
    after.factions = after.factions.filter(
      (faction) => faction.name !== "無所属"
    );
    after.districts[1].seats = 3;
    const [general] = after.committees;
    general.vacancies = 1;
    general.members = general.members
      .filter((seat) => !seat.identityKey.startsWith("架空"))
      .map((seat) =>
        seat.identityKey.startsWith("見本")
          ? { ...seat, role: "vice_chair" as const }
          : seat
      );
    after.committees[2].members = after.committees[2].members.filter(
      (seat) => !seat.identityKey.startsWith("架空")
    );
    expect(diffRoster(before, after)).toEqual([
      {
        title: "時点",
        lines: [
          "党派別議員名簿の時点: 令和8年8月12日現在 → 令和8年11月1日現在",
        ],
      },
      { title: "名簿から外れた議員", lines: ["架空 次郎（松本市・東筑摩郡）"] },
      {
        title: "議員の所属などの変更",
        lines: [
          "見本 太郎: 会派 見本の会 → 例示クラブ",
          "見本 太郎: 会派の役職 団長 → なし",
        ],
      },
      {
        title: "会派",
        lines: [
          "見本の会: 3人 → 2人",
          "例示クラブ: 2人 → 3人",
          "なくなった会派: 無所属",
        ],
      },
      {
        title: "選挙区",
        lines: ["松本市・東筑摩郡（定数2） → 松本市・東筑摩郡（定数3）"],
      },
      {
        title: "委員会",
        lines: [
          "総務企画警察委員会: 定数4・欠員0 → 定数4・欠員1",
          "総務企画警察委員会: 見本 太郎 委員 → 副委員長",
          "総務企画警察委員会: 架空 次郎が外れる",
          "決算特別委員会: 架空 次郎が外れる",
        ],
      },
    ]);
  });
});
