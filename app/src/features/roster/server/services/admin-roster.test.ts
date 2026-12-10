import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  buildSampleRosterContent,
  E2E_DRAFT_MEMBER,
  SAMPLE_ROSTER_SOURCES,
} from "../../../../../db/seed/sample-roster.ts";
import type { RosterContent } from "../../shared/types/roster-content.ts";
import { createDraftRosterSnapshot } from "../repositories/roster-repository.ts";
import {
  discardDraftRoster,
  loadAdminRoster,
  publishDraftRoster,
} from "./admin-roster.ts";
import {
  loadPublishedFactionHistory,
  loadPublishedRoster,
} from "./public-roster-pages.ts";

describe("名簿の公開（管理画面と公開ページ）", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  function createDraft(content: RosterContent, contentHash: string) {
    return createDraftRosterSnapshot(testDb.db, {
      content,
      sources: SAMPLE_ROSTER_SOURCES,
      warnings: [],
      contentHash,
    });
  }

  it("下書きは、公開するまで公開ページに出ない", async () => {
    const draft = await createDraft(buildSampleRosterContent(), "hash-1");
    expect(await loadPublishedRoster(testDb.db)).toBeNull();
    expect(await loadPublishedFactionHistory(testDb.db, "mihon-tarou")).toEqual(
      []
    );

    const admin = await loadAdminRoster(testDb.db);
    expect(admin.current).toBeNull();
    expect(admin.draft?.snapshot.id).toBe(draft.id);
    expect(admin.draft?.diff.map((section) => section.title)).toEqual([
      "はじめての公開",
    ]);
  });

  it("公開すると公開ページに出て、一覧と議員のページのキャッシュを消す URL を返す", async () => {
    const admin = await loadAdminRoster(testDb.db);
    const id = admin.draft?.snapshot.id as number;
    const result = await publishDraftRoster(testDb.db, id);
    expect(result).toEqual({
      ok: true,
      purgePaths: [
        "/members",
        "/factions",
        "/committees",
        "/members/mihon-tarou",
        "/members/reiyama-hanako",
        "/members/tameshida-ichirou",
        "/members/karino-midori",
        "/members/kakuu-jirou",
        "/members/mogi-saburou",
      ],
    });
    // もう下書きではないので、もう一度は公開できない。
    expect(await publishDraftRoster(testDb.db, id)).toEqual({
      ok: false,
      reason: "not_found",
    });

    const published = await loadPublishedRoster(testDb.db);
    expect(published?.content).toEqual(buildSampleRosterContent());
    expect(published?.sources).toMatchObject({
      factionAsOf: "2026-08-12",
      districtUpdatedOn: "2026-09-02",
      committeeUpdatedOn: "2026-09-03",
      factionSourceUrl: SAMPLE_ROSTER_SOURCES.factionSourceUrl,
    });
    expect(published?.sources.lastConfirmedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("次の下書きには、公開している版との違いを添える。公開しないとしても公開ページは変わらない", async () => {
    const draft = await createDraft(
      buildSampleRosterContent([E2E_DRAFT_MEMBER]),
      "hash-2"
    );
    const admin = await loadAdminRoster(testDb.db);
    expect(admin.draft?.diff).toEqual([
      { title: "名簿に加わった議員", lines: ["新見 四郎（長野市・上水内郡）"] },
      { title: "会派", lines: ["例示クラブ: 2人 → 3人"] },
    ]);

    expect(await discardDraftRoster(testDb.db, draft.id)).toBe(true);
    expect(await discardDraftRoster(testDb.db, draft.id)).toBe(false);
    expect(
      (await loadPublishedRoster(testDb.db))?.content.members
    ).toHaveLength(6);
  });

  it("議員がいなくなった版を公開すると、いなくなった議員のページのキャッシュも消す", async () => {
    const content = buildSampleRosterContent();
    content.members = content.members.filter(
      (member) => member.slug !== "kakuu-jirou"
    );
    content.committees = content.committees.map((committee) => ({
      ...committee,
      members: committee.members.filter(
        (seat) => !seat.identityKey.startsWith("架空")
      ),
    }));
    const draft = await createDraft(content, "hash-3");
    const result = await publishDraftRoster(testDb.db, draft.id);
    expect(result.ok && result.purgePaths).toContain("/members/kakuu-jirou");
    expect(await loadPublishedFactionHistory(testDb.db, "kakuu-jirou")).toEqual(
      [{ factionAsOf: "2026-08-12", factionName: "無所属" }]
    );
  });
});
