import { fetchRecords, rosterSnapshots } from "@schema";
import { asc, desc, eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  findCurrentPublishedRosterSnapshot,
  findDraftRosterSnapshot,
  loadRosterContent,
  resolveDraftRosterSnapshot,
} from "#src/features/roster/server/repositories/roster-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import {
  FIXTURE_URLS,
  readFixture,
} from "../../shared/utils/fixtures/read-fixture.ts";
import type { ImportRunner } from "./run-assembly-site-import.ts";
import { runRosterImport } from "./run-roster-import.ts";
import type { PageFetcher } from "./site-fetcher.ts";

/** 保存した HTML を返す、県議会サイトの代わり。 */
const PAGES: Record<string, string> = {
  [FIXTURE_URLS.rosterIndex]: "roster-index.html",
  [FIXTURE_URLS.factionRoster]: "faction-roster.html",
  [FIXTURE_URLS.districtRoster]: "district-roster.html",
  [FIXTURE_URLS.committeeRoster]: "committee-roster.html",
};

const encoder = new TextEncoder();

function createFakeFetcher(
  overrides: Record<string, string> = {}
): PageFetcher & { requested: string[] } {
  const requested: string[] = [];
  const fetcher = async (url: string) => {
    requested.push(url);
    const html =
      overrides[url] ?? (PAGES[url] ? readFixture(PAGES[url]) : undefined);
    if (html === undefined) {
      return { status: 404, contentType: "text/html", body: new Uint8Array() };
    }
    return {
      status: 200,
      contentType: "text/html",
      body: encoder.encode(html),
    };
  };
  return Object.assign(fetcher, { requested });
}

function createRunner(): ImportRunner & { pauses: number; steps: string[] } {
  const runner = {
    pauses: 0,
    steps: [] as string[],
    step: <T>(name: string, run: () => Promise<T>) => {
      runner.steps.push(name);
      return run();
    },
    pause: async () => {
      runner.pauses += 1;
    },
  };
  return runner;
}

describe("runRosterImport", () => {
  let testDb: TestDb;

  beforeAll(async () => {
    testDb = await createTestDb();
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  async function snapshotStatuses() {
    return (
      await testDb.db
        .select({ status: rosterSnapshots.status })
        .from(rosterSnapshots)
        .orderBy(asc(rosterSnapshots.id))
    ).map((row) => row.status);
  }

  it("議員の紹介から3つの名簿を辿り、下書きの版を作る", async () => {
    const fetcher = createFakeFetcher();
    const runner = createRunner();
    const result = await runRosterImport(
      { db: testDb.db, fetchPage: fetcher },
      runner
    );
    expect(result.pages).toBe(4);
    expect(result.skipped).toEqual([]);
    expect(result.saved).toMatchObject({ action: "create", warnings: 0 });
    expect(fetcher.requested).toEqual([
      FIXTURE_URLS.rosterIndex,
      FIXTURE_URLS.districtRoster,
      FIXTURE_URLS.factionRoster,
      FIXTURE_URLS.committeeRoster,
    ]);
    expect(runner.pauses).toBe(3);
    expect(runner.steps.at(-1)).toBe("名簿の版を作る");

    const draft = await findDraftRosterSnapshot(testDb.db);
    expect(draft).toMatchObject({
      status: "draft",
      factionAsOf: "2026-08-12",
      districtUpdatedOn: "2026-09-02",
      committeeUpdatedOn: "2026-09-03",
      factionSourceUrl: FIXTURE_URLS.factionRoster,
      districtSourceUrl: FIXTURE_URLS.districtRoster,
      committeeSourceUrl: FIXTURE_URLS.committeeRoster,
      warnings: [],
    });
    const content = await loadRosterContent(
      testDb.db,
      draft as NonNullable<typeof draft>
    );
    expect(content.factions).toHaveLength(6);
    expect(content.districts).toHaveLength(23);
    expect(content.members).toHaveLength(57);
    expect(content.committees).toHaveLength(9);
    expect(await findCurrentPublishedRosterSnapshot(testDb.db)).toBeNull();

    // 取得のたびに、取得の記録が残る（本文は残さない）。
    const records = await testDb.db
      .select()
      .from(fetchRecords)
      .orderBy(asc(fetchRecords.id));
    expect(
      records.map((record) => [record.pageKind, record.outcome, record.changed])
    ).toEqual([
      ["roster_index", "succeeded", true],
      ["district_roster", "succeeded", true],
      ["faction_roster", "succeeded", true],
      ["committee_roster", "succeeded", true],
    ]);
  });

  it("もう一度読んでも、下書きと同じなら作り直さない", async () => {
    const draft = await findDraftRosterSnapshot(testDb.db);
    const result = await runRosterImport(
      { db: testDb.db, fetchPage: createFakeFetcher() },
      createRunner()
    );
    expect(result.saved).toEqual({
      action: "draft_unchanged",
      snapshotId: draft?.id,
      warnings: 0,
    });
    expect(await snapshotStatuses()).toEqual(["draft"]);
  });

  it("公開したあとは、同じ内容なら版を作らず、公開した版を書き換えない", async () => {
    const draft = await findDraftRosterSnapshot(testDb.db);
    await resolveDraftRosterSnapshot(
      testDb.db,
      draft?.id as number,
      "published"
    );
    const result = await runRosterImport(
      { db: testDb.db, fetchPage: createFakeFetcher() },
      createRunner()
    );
    expect(result.saved).toMatchObject({
      action: "unchanged",
      snapshotId: draft?.id,
    });
    expect(await snapshotStatuses()).toEqual(["published"]);
  });

  it("名簿が変わったら、公開した版はそのままに、新しい下書きを作る。slug は引き継ぐ", async () => {
    const published = await findCurrentPublishedRosterSnapshot(testDb.db);
    const before = await loadRosterContent(
      testDb.db,
      published as NonNullable<typeof published>
    );
    // 党派別議員名簿で、青木 崇に役職が付いた。
    const changed = readFixture("faction-roster.html").replace(
      '<td align="center">－</td>\n<td align="center">青木',
      '<td align="center">副幹事長</td>\n<td align="center">青木'
    );
    expect(changed).not.toBe(readFixture("faction-roster.html"));
    const result = await runRosterImport(
      {
        db: testDb.db,
        fetchPage: createFakeFetcher({
          [FIXTURE_URLS.factionRoster]: changed,
        }),
      },
      createRunner()
    );
    expect(result.saved).toMatchObject({ action: "create" });
    expect(await snapshotStatuses()).toEqual(["published", "draft"]);

    const draft = await findDraftRosterSnapshot(testDb.db);
    const after = await loadRosterContent(
      testDb.db,
      draft as NonNullable<typeof draft>
    );
    expect(after.members.map((member) => member.slug)).toEqual(
      before.members.map((member) => member.slug)
    );
    expect(
      after.members.find((member) => member.familyName === "青木")?.factionRole
    ).toBe("副幹事長");
    // 公開した版は書き換えない。
    expect(
      (
        await loadRosterContent(
          testDb.db,
          published as NonNullable<typeof published>
        )
      ).members.find((member) => member.familyName === "青木")?.factionRole
    ).toBeNull();
  });

  it("名簿のどれかを読めなければ、版を作らず、読めなかったことを記録する", async () => {
    const draftBefore = await findDraftRosterSnapshot(testDb.db);
    const result = await runRosterImport(
      {
        db: testDb.db,
        fetchPage: createFakeFetcher({
          [FIXTURE_URLS.committeeRoster]:
            "<html><body><h1>委員会別議員名簿</h1><p>工事中</p></body></html>",
        }),
      },
      createRunner()
    );
    expect(result.pages).toBe(4);
    expect(result.saved).toBeNull();
    expect((await findDraftRosterSnapshot(testDb.db))?.id).toBe(
      draftBefore?.id
    );
    const [record] = await testDb.db
      .select()
      .from(fetchRecords)
      .where(eq(fetchRecords.pageKind, "committee_roster"))
      .orderBy(desc(fetchRecords.id))
      .limit(1);
    expect(record).toMatchObject({
      outcome: "unreadable",
      errorKind: "heading_not_found",
    });
  });

  it("1回に取得するページ数に上限がある", async () => {
    const fetcher = createFakeFetcher();
    const result = await runRosterImport(
      { db: testDb.db, fetchPage: fetcher },
      createRunner(),
      { maxPages: 2 }
    );
    expect(result.pages).toBe(2);
    expect(result.saved).toBeNull();
    expect(result.skipped).toEqual([
      FIXTURE_URLS.factionRoster,
      FIXTURE_URLS.committeeRoster,
    ]);
    expect(fetcher.requested).toHaveLength(2);
  });
});
