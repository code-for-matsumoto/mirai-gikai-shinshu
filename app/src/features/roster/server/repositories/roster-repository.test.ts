import { rosterMembers, rosterSnapshots } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  buildSampleRosterContent,
  E2E_DRAFT_MEMBER,
  SAMPLE_ROSTER_SOURCES,
} from "../../../../../db/seed/sample-roster.ts";
import type { RosterContent } from "../../shared/types/roster-content.ts";
import {
  createDraftRosterSnapshot,
  deleteRosterSnapshot,
  findCurrentPublishedRosterSnapshot,
  findDraftRosterSnapshot,
  findKnownMemberSlugs,
  findPublishedFactionHistory,
  findRosterSnapshots,
  loadRosterContent,
  resolveDraftRosterSnapshot,
  touchRosterSnapshot,
} from "./roster-repository.ts";

/** 議員を n 人にふやした名簿（D1 の1クエリの値の数の上限を超えるか確かめる）。 */
function manyMembers(count: number): RosterContent {
  const content = buildSampleRosterContent();
  const [template] = content.members;
  content.members = Array.from({ length: count }, (_, index) => ({
    ...template,
    identityKey: `見本${index}|みほん${index}`,
    slug: `mihon-${index}`,
    givenName: `${index}`,
  }));
  content.committees = content.committees.map((committee) => ({
    ...committee,
    members: content.members
      .slice(0, 20)
      .map((member) => ({ identityKey: member.identityKey, role: "member" })),
  }));
  return content;
}

describe("roster-repository", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function createDraft(content: RosterContent, contentHash: string) {
    return createDraftRosterSnapshot(testDb.db, {
      content,
      sources: SAMPLE_ROSTER_SOURCES,
      warnings: ["確かめてほしいこと"],
      contentHash,
    });
  }

  it("下書きの版を作り、読んだ中身が作ったものと同じになる", async () => {
    const content = buildSampleRosterContent();
    const snapshot = await createDraft(content, "hash-1");
    expect(snapshot).toMatchObject({
      status: "draft",
      contentHash: "hash-1",
      factionAsOf: "2026-08-12",
      warnings: ["確かめてほしいこと"],
      publishedAt: null,
      ...SAMPLE_ROSTER_SOURCES,
    });
    expect(await loadRosterContent(testDb.db, snapshot)).toEqual(content);
    expect((await findDraftRosterSnapshot(testDb.db))?.id).toBe(snapshot.id);
    expect(await findCurrentPublishedRosterSnapshot(testDb.db)).toBeNull();
  });

  it("下書きは同時に1つまで", async () => {
    await expect(
      createDraft(buildSampleRosterContent(), "hash-2")
    ).rejects.toThrow();
  });

  it("公開すると、いま公開している版になる。下書きでなければ変えない", async () => {
    const draft = await findDraftRosterSnapshot(testDb.db);
    if (!draft) throw new Error("下書きがない");
    expect(
      await resolveDraftRosterSnapshot(testDb.db, draft.id, "published")
    ).toBe(true);
    expect(
      await resolveDraftRosterSnapshot(testDb.db, draft.id, "discarded")
    ).toBe(false);
    const current = await findCurrentPublishedRosterSnapshot(testDb.db);
    expect(current).toMatchObject({ id: draft.id, status: "published" });
    expect(current?.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(await findDraftRosterSnapshot(testDb.db)).toBeNull();
  });

  it("確かめた日時を記録しても、中身は変わらない", async () => {
    const current = await findCurrentPublishedRosterSnapshot(testDb.db);
    if (!current) throw new Error("公開した版がない");
    await testDb.db
      .update(rosterSnapshots)
      .set({ lastConfirmedAt: "2026-01-01T00:00:00Z" })
      .where(eq(rosterSnapshots.id, current.id));
    await touchRosterSnapshot(testDb.db, current.id);
    const touched = await findCurrentPublishedRosterSnapshot(testDb.db);
    expect(touched?.lastConfirmedAt).not.toBe("2026-01-01T00:00:00Z");
    expect(touched?.contentHash).toBe(current.contentHash);
  });

  it("「公開しない」にした版は、公開している版を変えない", async () => {
    const before = await findCurrentPublishedRosterSnapshot(testDb.db);
    const draft = await createDraft(
      buildSampleRosterContent([E2E_DRAFT_MEMBER]),
      "hash-3"
    );
    expect(
      await resolveDraftRosterSnapshot(testDb.db, draft.id, "discarded")
    ).toBe(true);
    expect((await findCurrentPublishedRosterSnapshot(testDb.db))?.id).toBe(
      before?.id
    );
    expect(
      (await findRosterSnapshots(testDb.db)).map((snapshot) => snapshot.status)
    ).toEqual(["discarded", "published"]);
  });

  it("これまでの版の議員の鍵と slug を、重ならずに返す", async () => {
    const known = await findKnownMemberSlugs(testDb.db);
    expect(known).toHaveLength(7);
    expect(known).toContainEqual({
      identityKey: "新見四郎|にいみしろう",
      slug: "niimi-shirou",
    });
  });

  it("公開した版での会派の所属を、時点の古い順に返す（公開しなかった版は含めない）", async () => {
    const later = buildSampleRosterContent();
    later.factionAsOf = "2026-11-01";
    later.members[0].factionName = "例示クラブ";
    later.members[0].factionRole = null;
    const draft = await createDraft(later, "hash-4");
    await resolveDraftRosterSnapshot(testDb.db, draft.id, "published");
    expect(await findPublishedFactionHistory(testDb.db, "mihon-tarou")).toEqual(
      [
        expect.objectContaining({
          factionAsOf: "2026-08-12",
          factionName: "見本の会",
          factionRole: "団長",
        }),
        expect.objectContaining({
          factionAsOf: "2026-11-01",
          factionName: "例示クラブ",
          factionRole: null,
        }),
      ]
    );
    expect(
      await findPublishedFactionHistory(testDb.db, "niimi-shirou")
    ).toEqual([]);
  });

  it("議員が多くても（1クエリの値の数の上限を超えても）作れる", async () => {
    const content = manyMembers(60);
    const draft = await createDraft(content, "hash-5");
    expect(await loadRosterContent(testDb.db, draft)).toEqual(content);
    await deleteRosterSnapshot(testDb.db, draft.id);
    expect(
      await testDb.db
        .select()
        .from(rosterMembers)
        .where(eq(rosterMembers.snapshotId, draft.id))
    ).toEqual([]);
  });

  it("途中で失敗したら、作りかけの版を残さない", async () => {
    const content = buildSampleRosterContent();
    content.members[0].districtSlug = "missing";
    await expect(createDraft(content, "hash-6")).rejects.toThrow(
      "選挙区「missing」が版にない"
    );
    expect(await findDraftRosterSnapshot(testDb.db)).toBeNull();
  });

  it("slug の形と、URL の形を CHECK 制約で縛る", async () => {
    const badSlug = buildSampleRosterContent();
    badSlug.members[0].slug = "見本";
    await expect(createDraft(badSlug, "hash-7")).rejects.toThrow();
    const badUrl = buildSampleRosterContent();
    badUrl.members[0].profileUrl = "javascript:alert(1)";
    await expect(createDraft(badUrl, "hash-8")).rejects.toThrow();
    expect(await findDraftRosterSnapshot(testDb.db)).toBeNull();
  });
});
