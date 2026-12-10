import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import {
  createDraftRosterSnapshot,
  resolveDraftRosterSnapshot,
} from "#src/features/roster/server/repositories/roster-repository.ts";
import { hashRosterContent } from "#src/features/roster/shared/utils/roster-content-hash.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  buildSampleRosterContent,
  SAMPLE_ROSTER_SOURCES,
} from "../../../../../db/seed/sample-roster.ts";
import type { QuestionNoticeEntry } from "../../shared/types/question-notice-content.ts";
import {
  discardQuestionNotices,
  linkQuestionNoticeSpeaker,
  loadAdminQuestionNotices,
  publishQuestionNotices,
  withdrawQuestionNotices,
} from "./admin-question-notices.ts";
import {
  loadMemberQuestionNotices,
  loadQuestionNoticeListPage,
} from "./public-question-notice-pages.ts";
import { saveQuestionNoticeImport } from "./save-question-notice-import.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/hatsugen.html";
const SESSION_SLUG = "2026-11-regular";

function entry(
  kind: QuestionNoticeEntry["kind"],
  speakingOn: string,
  order: number,
  name: string,
  kana: string,
  topics: string[]
): QuestionNoticeEntry {
  return {
    kind,
    speakingOn,
    speakingOrder: order,
    speakerName: name,
    speakerKana: kana,
    factionLabel: "見本会",
    topics,
  };
}

const ENTRIES = [
  entry("representative", "2026-12-01", 1, "見本 太郎", "みほん たろう", [
    "県の財政について",
  ]),
  entry("general", "2026-12-03", 1, "例山 花子", "れいやま はなこ", [
    "森林の整備について",
    "観光について",
  ]),
  // 名簿の「試田 一郎」と、氏名の表記が違う（ふりがなは同じ）。
  entry("general", "2026-12-03", 2, "試田 壱郎", "ためしだ いちろう", [
    "道路について",
  ]),
  // 名簿にいない人。
  entry("general", "2026-12-04", 3, "名簿 外子", "めいぼ そとこ", [
    "医療について",
  ]),
];

describe("発言通告の管理画面と公開ページ", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let slugs: Map<string, string>;
  let draftId: number;

  beforeAll(async () => {
    testDb = await createTestDb();
    session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
    const content = buildSampleRosterContent();
    slugs = new Map(
      content.members.map((member) => [member.familyName, member.slug])
    );
    const roster = await createDraftRosterSnapshot(testDb.db, {
      content,
      sources: SAMPLE_ROSTER_SOURCES,
      warnings: [],
      contentHash: await hashRosterContent(content),
    });
    await resolveDraftRosterSnapshot(testDb.db, roster.id, "published");
    const saved = await saveQuestionNoticeImport(testDb.db, {
      sessionId: session.id,
      sourceUrl: SOURCE,
      entries: ENTRIES,
    });
    draftId = saved.snapshotId;
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("名簿と一致しなかった発言者を、候補の議員と一緒に出す", async () => {
    const data = await loadAdminQuestionNotices(testDb.db, session.id);
    expect(data?.draft?.pendingCount).toBe(2);
    expect(data?.draft?.diff).toBeNull();
    expect(
      data?.draft?.reviewSpeakers.map((speaker) => ({
        name: speaker.speakerName,
        link: speaker.memberLink,
        suggestions: speaker.suggestions.map((member) => member.slug),
      }))
    ).toEqual([
      {
        name: "試田 壱郎",
        link: "pending",
        suggestions: [slugs.get("試田")],
      },
      { name: "名簿 外子", link: "pending", suggestions: [] },
    ]);
    expect(data?.rosterMembers).toHaveLength(6);
  });

  it("公開する前は、公開ページに出さない", async () => {
    expect(
      await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG)
    ).toBeNull();
    expect(
      await loadMemberQuestionNotices(testDb.db, slugs.get("見本") ?? "")
    ).toEqual([]);
  });

  it("確認待ちが残っていれば公開しない", async () => {
    expect(await publishQuestionNotices(testDb.db, draftId)).toEqual({
      ok: false,
      reason: "pending_speakers",
    });
  });

  it("名簿にいない議員は選べない。名簿の議員を選ぶか、結びつけないと決める", async () => {
    const data = await loadAdminQuestionNotices(testDb.db, session.id);
    const [kanji, outsider] = data?.draft?.reviewSpeakers ?? [];
    expect(
      await linkQuestionNoticeSpeaker(testDb.db, {
        snapshotId: draftId,
        speakerKey: kanji.speakerKey,
        memberSlug: "no-such-member",
      })
    ).toBe(0);
    expect(
      await linkQuestionNoticeSpeaker(testDb.db, {
        snapshotId: draftId,
        speakerKey: kanji.speakerKey,
        memberSlug: slugs.get("試田") ?? null,
      })
    ).toBe(1);
    expect(
      await linkQuestionNoticeSpeaker(testDb.db, {
        snapshotId: draftId,
        speakerKey: outsider.speakerKey,
        memberSlug: null,
      })
    ).toBe(1);
    const after = await loadAdminQuestionNotices(testDb.db, session.id);
    expect(after?.draft?.pendingCount).toBe(0);
    expect(
      after?.draft?.reviewSpeakers.map((speaker) => speaker.memberLink)
    ).toEqual(["manual", "unlinked"]);
  });

  it("公開すると、会期のページ・発言通告のページ・結びつけた議員のページのキャッシュを消す", async () => {
    const result = await publishQuestionNotices(testDb.db, draftId);
    expect(result).toMatchObject({ ok: true, snapshotId: draftId });
    if (!result.ok) return;
    expect(result.purgePaths).toEqual([
      `/sessions/${SESSION_SLUG}`,
      `/sessions/${SESSION_SLUG}/questions`,
      `/members/${slugs.get("見本")}`,
      `/members/${slugs.get("例山")}`,
      `/members/${slugs.get("試田")}`,
    ]);
  });

  it("公開ページは、日ごと・種類ごとに並べ、結びつけた議員だけをリンクにする", async () => {
    const page = await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG);
    expect(page?.session).toEqual({
      slug: SESSION_SLUG,
      name: "令和8年11月定例会",
    });
    expect(page?.speakerCount).toBe(4);
    expect(page?.source.url).toBe(SOURCE);
    expect(page?.source.lastConfirmedOn).not.toBeNull();
    expect(
      page?.days.map((day) => ({
        date: day.date,
        speakers: day.groups.flatMap((group) =>
          group.items.map((item) => [item.speakerName, item.memberSlug])
        ),
      }))
    ).toEqual([
      {
        date: "2026-12-01",
        speakers: [["見本 太郎", slugs.get("見本")]],
      },
      {
        date: "2026-12-03",
        speakers: [
          ["例山 花子", slugs.get("例山")],
          ["試田 壱郎", slugs.get("試田")],
        ],
      },
      { date: "2026-12-04", speakers: [["名簿 外子", null]] },
    ]);
  });

  it("議員のページに、その議員の通告を出す", async () => {
    expect(
      await loadMemberQuestionNotices(testDb.db, slugs.get("例山") ?? "")
    ).toEqual([
      {
        session: { slug: SESSION_SLUG, name: "令和8年11月定例会" },
        kind: "general",
        speakingOn: "2026-12-03",
        speakingOrder: 1,
        topics: ["森林の整備について", "観光について"],
        // 質問の要約（#38）は、まだ公開していない。
        summary: null,
      },
    ]);
  });

  it("内容が変わると、公開している版との違いを出す。「公開しない」にすると、公開ページは変わらない", async () => {
    const changed = [
      ...ENTRIES.slice(0, 3),
      entry("general", "2026-12-04", 3, "仮野 みどり", "かりの みどり", [
        "子育てについて",
      ]),
    ];
    const saved = await saveQuestionNoticeImport(testDb.db, {
      sessionId: session.id,
      sourceUrl: SOURCE,
      entries: changed,
    });
    // 前に決めた結びつけを引き継ぐので、確認待ちはない。
    expect(saved).toMatchObject({ action: "created", pendingSpeakers: 0 });
    const data = await loadAdminQuestionNotices(testDb.db, session.id);
    expect(data?.draft?.diff).toEqual([
      "追加: 一般質問 12月4日 3番 仮野 みどり",
      "削除: 一般質問 12月4日 3番 名簿 外子",
    ]);
    expect(await discardQuestionNotices(testDb.db, saved.snapshotId)).toEqual(
      expect.objectContaining({ ok: true, purgePaths: [] })
    );
    expect(
      (await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG))?.speakerCount
    ).toBe(4);
  });

  it("非公開に戻すと、公開ページから消え、議員のページのキャッシュも消す", async () => {
    const result = await withdrawQuestionNotices(testDb.db, draftId);
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) return;
    expect(result.purgePaths).toContain(`/members/${slugs.get("見本")}`);
    expect(
      await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG)
    ).toBeNull();
    expect(
      await loadMemberQuestionNotices(testDb.db, slugs.get("見本") ?? "")
    ).toEqual([]);
    expect(await withdrawQuestionNotices(testDb.db, draftId)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});
