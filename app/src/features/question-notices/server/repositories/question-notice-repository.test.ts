import { questionNoticeSnapshots } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type { QuestionNoticeEntry } from "../../shared/types/question-notice-content.ts";
import { speakerKey } from "../../shared/utils/speaker-links.ts";
import {
  countPublishedQuestionNotices,
  createDraftQuestionNoticeSnapshot,
  discardDraftQuestionNoticeSnapshot,
  findDraftQuestionNoticeSnapshot,
  findPendingQuestionNotices,
  findPublishedQuestionNotices,
  findPublishedQuestionNoticesForMember,
  findQuestionNoticeSessionsForAdmin,
  findSpeakerDecisions,
  loadQuestionNotices,
  publishDraftQuestionNoticeSnapshot,
  type ResolvedQuestionNotice,
  updateDraftSpeakerLink,
  withdrawPublishedQuestionNoticeSnapshot,
} from "./question-notice-repository.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/hatsugen.html";

function entry(
  order: number,
  name: string,
  kana: string,
  topics: string[]
): QuestionNoticeEntry {
  return {
    kind: order <= 2 ? "representative" : "general",
    speakingOn: order <= 2 ? "2026-12-01" : "2026-12-03",
    speakingOrder: order,
    speakerName: name,
    speakerKana: kana,
    factionLabel: "見本の会",
    topics,
  };
}

function resolved(
  base: QuestionNoticeEntry,
  link: Pick<ResolvedQuestionNotice, "memberSlug" | "memberLink">
): ResolvedQuestionNotice {
  return {
    ...base,
    ...link,
    speakerKey: speakerKey(base.speakerName, base.speakerKana),
  };
}

const TARO = entry(1, "見本 太郎", "みほん たろう", [
  "県の財政について",
  "子育ての支援について",
]);
const UNKNOWN = entry(2, "未登録 一子", "みとうろく かずこ", ["道路について"]);
const HANAKO = entry(3, "例山 花子", "れいやま はなこ", ["森林の整備について"]);

describe("question-notice-repository", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let otherSession: AssemblySession;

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
    otherSession = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
      sourceUrl: SOURCE,
    });
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function createDraft(
    sessionId: number,
    notices: ResolvedQuestionNotice[],
    contentHash = "hash"
  ) {
    return createDraftQuestionNoticeSnapshot(testDb.db, {
      sessionId,
      sourceUrl: SOURCE,
      contentHash,
      notices,
    });
  }

  it("下書きの版を作り、発言者と質問の項目を表の順に読める", async () => {
    const draft = await createDraft(session.id, [
      resolved(TARO, { memberSlug: "mihon-taro", memberLink: "roster" }),
      resolved(UNKNOWN, { memberSlug: null, memberLink: "pending" }),
    ]);
    expect(draft).toMatchObject({ status: "draft", publishedAt: null });

    const notices = await loadQuestionNotices(testDb.db, draft.id);
    expect(
      notices.map((notice) => ({
        name: notice.speakerName,
        order: notice.speakingOrder,
        link: notice.memberLink,
        topics: notice.topics.map((topic) => topic.title),
      }))
    ).toEqual([
      {
        name: "見本 太郎",
        order: 1,
        link: "roster",
        topics: ["県の財政について", "子育ての支援について"],
      },
      {
        name: "未登録 一子",
        order: 2,
        link: "pending",
        topics: ["道路について"],
      },
    ]);
  });

  it("下書きは会期ごとに1つまで", async () => {
    await expect(createDraft(session.id, [])).rejects.toThrow();
  });

  it("公開ページ用の読み出しは、下書きを返さない", async () => {
    expect(
      await findPublishedQuestionNotices(testDb.db, session.id)
    ).toBeNull();
    expect(await countPublishedQuestionNotices(testDb.db, session.id)).toBe(0);
    expect(
      await findPublishedQuestionNoticesForMember(testDb.db, "mihon-taro")
    ).toEqual([]);
  });

  it("確認待ちの発言者が残っていれば、公開できない", async () => {
    const draft = await findDraftQuestionNoticeSnapshot(testDb.db, session.id);
    if (!draft) throw new Error("下書きがない");
    expect(
      await publishDraftQuestionNoticeSnapshot(testDb.db, draft.id)
    ).toEqual({ ok: false, reason: "pending_speakers" });
    const [summary] = await findQuestionNoticeSessionsForAdmin(testDb.db);
    expect(summary).toMatchObject({
      session: { id: session.id },
      draft: { id: draft.id, notices: 2, pending: 1 },
      published: null,
    });
  });

  it("確認待ちの発言者に議員を選ぶか、結びつけないと決めると、公開できる", async () => {
    const draft = await findDraftQuestionNoticeSnapshot(testDb.db, session.id);
    if (!draft) throw new Error("下書きがない");
    const unknownKey = speakerKey(UNKNOWN.speakerName, UNKNOWN.speakerKana);

    // 名簿と一致した発言者は書き換えない。
    expect(
      await updateDraftSpeakerLink(testDb.db, {
        snapshotId: draft.id,
        speakerKey: speakerKey(TARO.speakerName, TARO.speakerKana),
        link: { memberSlug: null, memberLink: "unlinked" },
      })
    ).toBe(0);
    expect(
      await updateDraftSpeakerLink(testDb.db, {
        snapshotId: draft.id,
        speakerKey: unknownKey,
        link: { memberSlug: null, memberLink: "unlinked" },
      })
    ).toBe(1);
    expect(await findPendingQuestionNotices(testDb.db, draft.id)).toEqual([]);
    expect(await findSpeakerDecisions(testDb.db, [unknownKey])).toEqual([
      { speakerKey: unknownKey, memberSlug: null, memberLink: "unlinked" },
    ]);

    expect(
      await publishDraftQuestionNoticeSnapshot(testDb.db, draft.id)
    ).toEqual({ ok: true, sessionId: session.id, previousId: null });
    const published = await findPublishedQuestionNotices(testDb.db, session.id);
    expect(published?.snapshot).toMatchObject({
      id: draft.id,
      status: "published",
    });
    expect(published?.snapshot.publishedAt).not.toBeNull();
    expect(published?.notices).toHaveLength(2);
    expect(await countPublishedQuestionNotices(testDb.db, session.id)).toBe(2);

    // 公開した版は、結びつけを書き換えない。
    expect(
      await updateDraftSpeakerLink(testDb.db, {
        snapshotId: draft.id,
        speakerKey: unknownKey,
        link: { memberSlug: "mihon-taro", memberLink: "manual" },
      })
    ).toBe(0);
  });

  it("議員のページ用に、その議員の公開している通告を読む", async () => {
    const rows = await findPublishedQuestionNoticesForMember(
      testDb.db,
      "mihon-taro"
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      speakerName: "見本 太郎",
      session: { id: session.id, year: 2026, month: 11 },
      sourceUrl: SOURCE,
      topics: [
        expect.objectContaining({ title: "県の財政について" }),
        expect.objectContaining({ title: "子育ての支援について" }),
      ],
    });
  });

  it("新しい版を公開すると、前の版は交代になる", async () => {
    const draft = await createDraft(
      session.id,
      [
        resolved(TARO, { memberSlug: "mihon-taro", memberLink: "roster" }),
        resolved(HANAKO, {
          memberSlug: "reiyama-hanako",
          memberLink: "manual",
        }),
      ],
      "hash-2"
    );
    const previous = await findPublishedQuestionNotices(testDb.db, session.id);
    expect(
      await publishDraftQuestionNoticeSnapshot(testDb.db, draft.id)
    ).toEqual({
      ok: true,
      sessionId: session.id,
      previousId: previous?.snapshot.id,
    });
    const [old] = await testDb.db
      .select()
      .from(questionNoticeSnapshots)
      .where(eq(questionNoticeSnapshots.id, previous?.snapshot.id ?? 0));
    expect(old.status).toBe("superseded");
    expect(old.endedAt).not.toBeNull();
    expect(
      (await findPublishedQuestionNotices(testDb.db, session.id))?.snapshot.id
    ).toBe(draft.id);
    // 交代した版の通告は、議員のページに出さない。
    expect(
      await findPublishedQuestionNoticesForMember(testDb.db, "mihon-taro")
    ).toHaveLength(1);
    expect(
      await findPublishedQuestionNoticesForMember(testDb.db, "reiyama-hanako")
    ).toHaveLength(1);
  });

  it("下書きでなければ公開しない", async () => {
    const published = await findPublishedQuestionNotices(testDb.db, session.id);
    expect(
      await publishDraftQuestionNoticeSnapshot(
        testDb.db,
        published?.snapshot.id ?? 0
      )
    ).toEqual({ ok: false, reason: "not_found" });
  });

  it("公開している版を非公開に戻すと、公開ページから消える", async () => {
    const published = await findPublishedQuestionNotices(testDb.db, session.id);
    const id = published?.snapshot.id ?? 0;
    expect(await withdrawPublishedQuestionNoticeSnapshot(testDb.db, id)).toBe(
      true
    );
    expect(await withdrawPublishedQuestionNoticeSnapshot(testDb.db, id)).toBe(
      false
    );
    expect(
      await findPublishedQuestionNotices(testDb.db, session.id)
    ).toBeNull();
    expect(
      await findPublishedQuestionNoticesForMember(testDb.db, "mihon-taro")
    ).toEqual([]);
  });

  it("下書きを「公開しない」にできる。下書きでなければ何もしない", async () => {
    const draft = await createDraft(
      otherSession.id,
      [resolved(TARO, { memberSlug: "mihon-taro", memberLink: "roster" })],
      "hash-9"
    );
    expect(await discardDraftQuestionNoticeSnapshot(testDb.db, draft.id)).toBe(
      true
    );
    expect(await discardDraftQuestionNoticeSnapshot(testDb.db, draft.id)).toBe(
      false
    );
    expect(
      await findDraftQuestionNoticeSnapshot(testDb.db, otherSession.id)
    ).toBeNull();
    expect(
      await findPublishedQuestionNotices(testDb.db, otherSession.id)
    ).toBeNull();
  });

  it("発言者が多くても（D1 の1クエリの値の数の上限を超えても）版を作って読める", async () => {
    const many = Array.from({ length: 40 }, (_, index) =>
      resolved(
        entry(index + 3, `見本 ${index}`, `みほん ${index}`, [
          `項目A${index}`,
          `項目B${index}`,
        ]),
        { memberSlug: null, memberLink: "pending" }
      )
    );
    const draft = await createDraft(otherSession.id, many, "hash-many");
    const notices = await loadQuestionNotices(testDb.db, draft.id);
    expect(notices).toHaveLength(40);
    expect(notices.at(-1)?.topics.map((topic) => topic.title)).toEqual([
      "項目A39",
      "項目B39",
    ]);
  });
});
