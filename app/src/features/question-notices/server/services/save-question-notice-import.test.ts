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
import { speakerKey } from "../../shared/utils/speaker-links.ts";
import {
  discardDraftQuestionNoticeSnapshot,
  findQuestionNoticeSnapshotById,
  loadQuestionNotices,
  publishDraftQuestionNoticeSnapshot,
  updateDraftSpeakerLink,
} from "../repositories/question-notice-repository.ts";
import { saveQuestionNoticeImport } from "./save-question-notice-import.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/hatsugen.html";

function entry(
  order: number,
  name: string,
  kana: string,
  topics: string[]
): QuestionNoticeEntry {
  return {
    kind: "general",
    speakingOn: "2026-12-03",
    speakingOrder: order,
    speakerName: name,
    speakerKana: kana,
    factionLabel: null,
    topics,
  };
}

/** 名簿にいる議員（db/seed/sample-roster.ts の架空の議員）と、名簿にない表記の発言者。 */
const ENTRIES = [
  entry(1, "見本 太郎", "みほん たろう", ["県の財政について"]),
  entry(2, "例山 花子", "れいやま はなこ", ["森林の整備について"]),
  // 名簿の「試田 一郎」と、表記が違う。
  entry(3, "試田 壱郎", "ためしだ いちろう", ["道路について"]),
];

describe("saveQuestionNoticeImport", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let nextSession: AssemblySession;
  let slugs: Map<string, string>;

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
    nextSession = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2027,
      month: 2,
      openedOn: "2027-02-18",
      closedOn: "2027-03-17",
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
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  function save(entries: QuestionNoticeEntry[], sessionId = session.id) {
    return saveQuestionNoticeImport(testDb.db, {
      sessionId,
      sourceUrl: SOURCE,
      entries,
    });
  }

  it("名簿にいる発言者は議員に結びつけ、名簿にない表記の発言者は確認待ちで残す", async () => {
    const result = await save(ENTRIES);
    expect(result).toMatchObject({
      action: "created",
      speakers: 3,
      pendingSpeakers: 1,
    });
    const notices = await loadQuestionNotices(testDb.db, result.snapshotId);
    expect(
      notices.map((notice) => [
        notice.speakerName,
        notice.memberLink,
        notice.memberSlug,
      ])
    ).toEqual([
      ["見本 太郎", "roster", slugs.get("見本")],
      ["例山 花子", "roster", slugs.get("例山")],
      ["試田 壱郎", "pending", null],
    ]);
  });

  it("同じ内容をもう一度読むと、下書きを作り直さず、確かめた日時だけを記録する", async () => {
    const first = await save(ENTRIES);
    expect(first.action).toBe("draft_unchanged");
    expect(first.pendingSpeakers).toBe(1);
  });

  it("管理者が決めた結びつけは、内容が変わって下書きを作り直しても引き継ぐ", async () => {
    const draft = await save(ENTRIES);
    await updateDraftSpeakerLink(testDb.db, {
      snapshotId: draft.snapshotId,
      speakerKey: speakerKey("試田 壱郎", "ためしだ いちろう"),
      link: { memberSlug: slugs.get("試田") ?? null, memberLink: "manual" },
    });
    const changed = [
      ...ENTRIES,
      entry(4, "仮野 みどり", "かりの みどり", ["観光について"]),
    ];
    const result = await save(changed);
    expect(result).toMatchObject({ action: "created", pendingSpeakers: 0 });
    expect(result.snapshotId).not.toBe(draft.snapshotId);
    // 前の下書きは消える（下書きは会期に1つ）。
    expect(
      await findQuestionNoticeSnapshotById(testDb.db, draft.snapshotId)
    ).toBeNull();
    const notices = await loadQuestionNotices(testDb.db, result.snapshotId);
    expect(notices[2]).toMatchObject({
      memberLink: "manual",
      memberSlug: slugs.get("試田"),
    });
    // ほかの会期でも、同じ表記には同じ決めごとを使う。
    const next = await save([ENTRIES[2]], nextSession.id);
    expect(next.pendingSpeakers).toBe(0);
  });

  it("公開している版と同じなら下書きを作らず、違えば公開している版は書き換えずに下書きを作る", async () => {
    const changed = [
      ...ENTRIES,
      entry(4, "仮野 みどり", "かりの みどり", ["観光について"]),
    ];
    const draft = await save(changed);
    const published = await publishDraftQuestionNoticeSnapshot(
      testDb.db,
      draft.snapshotId
    );
    expect(published.ok).toBe(true);

    expect(await save(changed)).toMatchObject({
      action: "unchanged",
      snapshotId: draft.snapshotId,
    });

    const updated = await save(ENTRIES);
    expect(updated.action).toBe("created");
    expect(
      (await findQuestionNoticeSnapshotById(testDb.db, draft.snapshotId))
        ?.status
    ).toBe("published");
    expect(await loadQuestionNotices(testDb.db, draft.snapshotId)).toHaveLength(
      4
    );

    // 公開している版に戻ったら、判断待ちの下書きは消す。
    expect(await save(changed)).toMatchObject({ action: "unchanged" });
    expect(
      await findQuestionNoticeSnapshotById(testDb.db, updated.snapshotId)
    ).toBeNull();
  });

  it("「公開しない」とした版と同じ内容は、もう一度下書きにしない", async () => {
    const draft = await save(ENTRIES);
    expect(draft.action).toBe("created");
    await discardDraftQuestionNoticeSnapshot(testDb.db, draft.snapshotId);
    expect(await save(ENTRIES)).toMatchObject({
      action: "discarded_before",
      snapshotId: draft.snapshotId,
    });
  });
});
