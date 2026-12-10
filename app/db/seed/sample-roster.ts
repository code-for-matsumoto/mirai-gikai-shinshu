import type {
  RosterContent,
  RosterSources,
} from "#src/features/roster/shared/types/roster-content.ts";
import type {
  CommitteeKind,
  CommitteeRole,
} from "#src/features/roster/shared/types/roster-values.ts";
import {
  assignMemberSlugs,
  memberIdentityKey,
} from "#src/features/roster/shared/utils/member-slug.ts";
import { hashRosterContent } from "#src/features/roster/shared/utils/roster-content-hash.ts";
import {
  createDraftRosterSnapshot,
  resolveDraftRosterSnapshot,
} from "#src/features/roster/server/repositories/roster-repository.ts";
import type { SqliteSeedContext } from "void/seed";
import type { Database } from "#src/lib/database.ts";

/**
 * ローカルで名簿の公開ページを確かめるための、架空の名簿。
 *
 * 議員の氏名・会派は、すべて作ったもの（実在の議員の名前を使わない）。
 * 選挙区の名前と slug、委員会の名前は、県議会の名簿の形に合わせた。
 * 出典の URL は example.com にしてある（県議会サイトの名簿ではないため）。
 * 実際の名簿は、管理画面の「取り込み」の「名簿を読む」で取り込める。
 */

type SampleMember = {
  name: [string, string];
  kana: [string, string];
  districtSlug: string;
  factionName: string;
  factionRole?: string;
};

type SampleCommittee = {
  name: string;
  kind: CommitteeKind;
  seats: number;
  vacancies: number;
  /** [氏名（姓）, 役職] */
  members: [string, CommitteeRole][];
};

const DISTRICTS = [
  // 定数4に3人（欠員1）。通しのテストの下書きで1人足す。
  { slug: "naganosi", name: "長野市・上水内郡", seats: 4 },
  { slug: "matsumoto", name: "松本市・東筑摩郡", seats: 2 },
  { slug: "kiso", name: "木曽郡", seats: 1 },
];

const MEMBERS: SampleMember[] = [
  {
    name: ["見本", "太郎"],
    kana: ["みほん", "たろう"],
    districtSlug: "naganosi",
    factionName: "見本の会",
    factionRole: "団長",
  },
  {
    name: ["例山", "花子"],
    kana: ["れいやま", "はなこ"],
    districtSlug: "naganosi",
    factionName: "例示クラブ",
    factionRole: "代表",
  },
  {
    name: ["試田", "一郎"],
    kana: ["ためしだ", "いちろう"],
    districtSlug: "naganosi",
    factionName: "見本の会",
  },
  {
    name: ["仮野", "みどり"],
    kana: ["かりの", "みどり"],
    districtSlug: "matsumoto",
    factionName: "例示クラブ",
  },
  {
    name: ["架空", "次郎"],
    kana: ["かくう", "じろう"],
    districtSlug: "matsumoto",
    factionName: "無所属",
  },
  {
    name: ["模擬", "三郎"],
    kana: ["もぎ", "さぶろう"],
    districtSlug: "kiso",
    factionName: "見本の会",
    factionRole: "幹事長",
  },
];

const FACTIONS = [
  { name: "見本の会", shortName: "見本会", kind: "faction" as const },
  { name: "例示クラブ", shortName: "例示ク", kind: "faction" as const },
  { name: "無所属", shortName: "無所属", kind: "independent" as const },
];

const COMMITTEES: SampleCommittee[] = [
  {
    name: "総務企画警察委員会",
    kind: "standing",
    seats: 4,
    vacancies: 0,
    members: [
      ["模擬", "chair"],
      ["仮野", "vice_chair"],
      ["見本", "member"],
      ["架空", "member"],
    ],
  },
  {
    name: "議会運営委員会",
    kind: "steering",
    seats: 3,
    vacancies: 1,
    members: [
      ["見本", "chair"],
      ["例山", "vice_chair"],
    ],
  },
  {
    name: "決算特別委員会",
    kind: "special",
    seats: 3,
    vacancies: 0,
    members: [
      ["試田", "chair"],
      ["例山", "vice_chair"],
      ["架空", "member"],
    ],
  },
];

const SOURCE = "https://example.com/sample-roster";

export const SAMPLE_ROSTER_SOURCES: RosterSources = {
  districtUpdatedOn: "2026-09-02",
  committeeUpdatedOn: "2026-09-03",
  factionSourceUrl: `${SOURCE}/factions.html`,
  districtSourceUrl: `${SOURCE}/districts.html`,
  committeeSourceUrl: `${SOURCE}/committees.html`,
};

/** 架空の名簿の中身。extraMembers は、通しのテストの下書きで足す議員。 */
export function buildSampleRosterContent(
  extraMembers: SampleMember[] = []
): RosterContent {
  const samples = [...MEMBERS, ...extraMembers];
  const members = assignMemberSlugs(
    samples.map((sample) => {
      const person = {
        familyName: sample.name[0],
        givenName: sample.name[1],
        familyNameKana: sample.kana[0],
        givenNameKana: sample.kana[1],
      };
      return {
        ...person,
        identityKey: memberIdentityKey(person),
        districtSlug: sample.districtSlug,
        factionName: sample.factionName,
        factionRole: sample.factionRole ?? null,
        profileUrl: null,
      };
    }),
    []
  );
  const keyOf = (familyName: string) => {
    const member = members.find((entry) => entry.familyName === familyName);
    if (!member) {
      throw new Error(`見本の名簿に「${familyName}」がいない`);
    }
    return member.identityKey;
  };
  return {
    factionAsOf: "2026-08-12",
    termStartOn: "2023-04-30",
    termEndOn: "2027-04-29",
    factions: FACTIONS.map((faction) => ({
      ...faction,
      listedCount: samples.filter(
        (sample) => sample.factionName === faction.name
      ).length,
    })),
    districts: DISTRICTS,
    members,
    committees: COMMITTEES.map((committee) => ({
      ...committee,
      members: committee.members.map(([familyName, role]) => ({
        identityKey: keyOf(familyName),
        role,
      })),
    })),
  };
}

type SeedDatabase = SqliteSeedContext<Record<string, unknown>>["db"];

/**
 * 初期データの DB（ローカルの SQLite）を、repository の関数に渡せる形にする。
 * repository が使う insert・select・update・delete は同じように動く
 * （D1 にしかない batch は、名簿の repository では使っていない）。
 */
function asDatabase(db: SeedDatabase): Database {
  return db as unknown as Database;
}

/** 架空の名簿の版を作って、公開する。 */
export async function seedSampleRoster<TSchema extends Record<string, unknown>>(
  seedDb: SqliteSeedContext<TSchema>["db"]
): Promise<void> {
  const db = asDatabase(seedDb as SeedDatabase);
  const content = buildSampleRosterContent();
  const snapshot = await createDraftRosterSnapshot(db, {
    content,
    sources: SAMPLE_ROSTER_SOURCES,
    warnings: [],
    contentHash: await hashRosterContent(content),
  });
  await resolveDraftRosterSnapshot(db, snapshot.id, "published");
}

/** 通しのテストで、下書きの版に足す議員（架空）。 */
export const E2E_DRAFT_MEMBER: SampleMember = {
  name: ["新見", "四郎"],
  kana: ["にいみ", "しろう"],
  districtSlug: "naganosi",
  factionName: "例示クラブ",
};

/** 公開している版に1人足した、下書きの版を作る（通しのテスト用）。 */
export async function seedSampleRosterDraft<
  TSchema extends Record<string, unknown>,
>(seedDb: SqliteSeedContext<TSchema>["db"]): Promise<void> {
  const content = buildSampleRosterContent([E2E_DRAFT_MEMBER]);
  await createDraftRosterSnapshot(asDatabase(seedDb as SeedDatabase), {
    content,
    sources: SAMPLE_ROSTER_SOURCES,
    warnings: [],
    contentHash: await hashRosterContent(content),
  });
}
