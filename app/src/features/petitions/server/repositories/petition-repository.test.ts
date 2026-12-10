import { petitionChangeCandidates, petitions } from "@schema";
import { eq } from "void/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { createTestDb, type TestDb } from "#src/test-utils/create-test-db.ts";
import type {
  PetitionFieldChange,
  PetitionKind,
} from "../../shared/types/petition-values.ts";
import {
  applyPetitionChangeCandidates,
  dismissPetitionChangeCandidates,
  findPendingPetitionCandidateIdsBySession,
  findPendingPetitionCandidatesForAdmin,
} from "./petition-change-candidate-repository.ts";
import {
  countPublishedPetitionsBySessionId,
  findPetitionForAdmin,
  findPetitionPathSources,
  findPetitionsForAdmin,
  findPublishedPetitionByNumber,
  findPublishedPetitionsBySessionId,
  type Petition,
  publishDraftPetitionsInSession,
  publishPetitions,
  updatePetitionForAdmin,
  updatePetitionPublishStatus,
} from "./petition-repository.ts";

const SOURCE = "https://www.pref.nagano.lg.jp/gikai/seig.html";

describe("petition-repository", () => {
  let testDb: TestDb;
  let november: AssemblySession;
  let september: AssemblySession;

  async function addPetition(
    session: AssemblySession,
    kind: PetitionKind,
    number: number,
    publish: boolean
  ): Promise<Petition> {
    const [created] = await testDb.db
      .insert(petitions)
      .values({
        sessionId: session.id,
        kind,
        number,
        title: `見本の件名（${kind}${number}）`,
        sourceUrl: SOURCE,
        publishStatus: publish ? "published" : "draft",
      })
      .returning();
    return created;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    november = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: SOURCE,
    });
    september = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 9,
      openedOn: "2026-09-24",
      closedOn: "2026-10-14",
      sourceUrl: SOURCE,
    });
    await addPetition(november, "chinjo", 807, true);
    await addPetition(november, "chinjo", 806, true);
    await addPetition(november, "seigan", 19, true);
    await addPetition(november, "chinjo", 808, false);
    await addPetition(september, "chinjo", 757, false);
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開ページ用の読み出しは、公開したものだけを、請願 → 陳情・番号の順に返す", async () => {
    const rows = await findPublishedPetitionsBySessionId(
      testDb.db,
      november.id
    );
    expect(rows.map((row) => `${row.kind}:${row.number}`)).toEqual([
      "seigan:19",
      "chinjo:806",
      "chinjo:807",
    ]);
    expect(
      await findPublishedPetitionsBySessionId(testDb.db, september.id)
    ).toEqual([]);
    expect(
      await countPublishedPetitionsBySessionId(testDb.db, november.id)
    ).toBe(3);
    expect(
      await countPublishedPetitionsBySessionId(testDb.db, september.id)
    ).toBe(0);
  });

  it("公開ページ用の1件の読み出しは、下書き・ないものに null を返す", async () => {
    expect(
      await findPublishedPetitionByNumber(testDb.db, {
        sessionId: november.id,
        kind: "chinjo",
        number: 806,
      })
    ).toMatchObject({ number: 806 });
    expect(
      await findPublishedPetitionByNumber(testDb.db, {
        sessionId: november.id,
        kind: "chinjo",
        number: 808,
      })
    ).toBeNull();
    expect(
      await findPublishedPetitionByNumber(testDb.db, {
        sessionId: november.id,
        kind: "seigan",
        number: 806,
      })
    ).toBeNull();
  });

  it("管理画面用の読み出しは下書きも返し、絞り込める", async () => {
    const all = await findPetitionsForAdmin(testDb.db);
    expect(all.map((row) => `${row.kind}:${row.number}`)).toEqual([
      "seigan:19",
      "chinjo:806",
      "chinjo:807",
      "chinjo:808",
      "chinjo:757",
    ]);
    const drafts = await findPetitionsForAdmin(testDb.db, {
      publishStatus: "draft",
    });
    expect(drafts.map((row) => row.number)).toEqual([808, 757]);
    const seigan = await findPetitionsForAdmin(testDb.db, {
      sessionId: november.id,
      kind: "seigan",
    });
    expect(seigan.map((row) => row.number)).toEqual([19]);

    const detail = await findPetitionForAdmin(testDb.db, drafts[0].id);
    expect(detail?.session.id).toBe(november.id);
    expect(await findPetitionForAdmin(testDb.db, 9999)).toBeNull();
  });

  it("管理画面で編集した値を保存する。結果のない決まった日は CHECK 制約が断る", async () => {
    const [draft] = await findPetitionsForAdmin(testDb.db, {
      sessionId: september.id,
    });
    await updatePetitionForAdmin(testDb.db, draft.id, {
      title: "（個人名を省略）の見本の件名",
      titleSetManually: true,
      committeeName: "見本委員会",
      result: "adopted",
      decidedOn: "2026-10-14",
      sourceUrl: SOURCE,
    });
    expect(
      (await findPetitionForAdmin(testDb.db, draft.id))?.petition
    ).toMatchObject({
      title: "（個人名を省略）の見本の件名",
      titleSetManually: true,
      committeeName: "見本委員会",
      result: "adopted",
      decidedOn: "2026-10-14",
    });
    await expect(
      updatePetitionForAdmin(testDb.db, draft.id, {
        title: "見本",
        titleSetManually: true,
        committeeName: null,
        result: null,
        decidedOn: "2026-10-14",
        sourceUrl: SOURCE,
      })
    ).rejects.toThrow();
  });

  it("選んだ下書き・会期の下書きを公開し、公開したものを返す", async () => {
    const [draft808] = await findPetitionsForAdmin(testDb.db, {
      sessionId: november.id,
      publishStatus: "draft",
    });
    const published = await findPublishedPetitionsBySessionId(
      testDb.db,
      november.id
    );
    expect(
      await publishPetitions(testDb.db, [draft808.id, published[0].id])
    ).toEqual([
      {
        id: draft808.id,
        kind: draft808.kind,
        number: draft808.number,
        title: draft808.title,
      },
    ]);
    expect(
      await publishDraftPetitionsInSession(testDb.db, september.id)
    ).toHaveLength(1);
    expect(
      await publishDraftPetitionsInSession(testDb.db, september.id)
    ).toEqual([]);

    await updatePetitionPublishStatus(testDb.db, draft808.id, "draft");
    expect(
      (await findPublishedPetitionsBySessionId(testDb.db, november.id)).map(
        (row) => row.number
      )
    ).toEqual([19, 806, 807]);
  });

  it("キャッシュを消すための値を、下書きのものも含めて返す", async () => {
    const all = await findPetitionsForAdmin(testDb.db, {
      sessionId: november.id,
    });
    const sources = await findPetitionPathSources(
      testDb.db,
      all.map((row) => row.id)
    );
    expect(sources).toHaveLength(4);
    expect(sources[0].session).toEqual({
      id: november.id,
      kind: "regular",
      year: 2026,
      month: 11,
    });
  });
});

describe("petition-change-candidate-repository", () => {
  let testDb: TestDb;
  let session: AssemblySession;

  async function addPublished(number: number, values: Partial<Petition> = {}) {
    const [created] = await testDb.db
      .insert(petitions)
      .values({
        sessionId: session.id,
        kind: "chinjo",
        number,
        title: "見本の件名",
        sourceUrl: SOURCE,
        publishStatus: "published",
        ...values,
      })
      .returning();
    return created;
  }

  async function addCandidate(
    petitionId: number,
    changes: PetitionFieldChange[]
  ) {
    const [created] = await testDb.db
      .insert(petitionChangeCandidates)
      .values({ petitionId, changes, sourceUrl: SOURCE })
      .returning();
    return created;
  }

  async function findPetition(id: number) {
    const found = await findPetitionForAdmin(testDb.db, id);
    if (!found) throw new Error("ない");
    return found.petition;
  }

  async function candidateStatus(id: number) {
    const [row] = await testDb.db
      .select({ status: petitionChangeCandidates.status })
      .from(petitionChangeCandidates)
      .where(eq(petitionChangeCandidates.id, id));
    return row.status;
  }

  const DECIDE: PetitionFieldChange[] = [
    { field: "result", from: null, to: "adopted" },
    { field: "decidedOn", from: null, to: "2026-12-11" },
  ];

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
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("判断待ちの候補をまとめて反映し、変更前が違うものは反映しない", async () => {
    const a = await addPublished(1);
    const b = await addPublished(2);
    const c = await addPublished(3, {
      result: "rejected",
      decidedOn: "2026-12-04",
    });
    const ca = await addCandidate(a.id, DECIDE);
    const cb = await addCandidate(b.id, DECIDE);
    const cc = await addCandidate(c.id, DECIDE);

    const pending = await findPendingPetitionCandidatesForAdmin(testDb.db, {
      sessionId: session.id,
    });
    expect(pending.map((candidate) => candidate.petition.number)).toEqual([
      1, 2, 3,
    ]);
    expect(
      await findPendingPetitionCandidateIdsBySession(testDb.db, session.id)
    ).toHaveLength(3);

    const result = await applyPetitionChangeCandidates(testDb.db, [
      ca.id,
      cb.id,
      cc.id,
      9999,
    ]);
    expect(result).toEqual({
      appliedPetitionIds: [a.id, b.id],
      applied: 2,
      stale: 1,
      invalid: 0,
      skipped: 1,
    });
    expect(await findPetition(a.id)).toMatchObject({
      result: "adopted",
      decidedOn: "2026-12-11",
    });
    expect(await findPetition(c.id)).toMatchObject({ result: "rejected" });
    expect(await candidateStatus(ca.id)).toBe("applied");
    expect(await candidateStatus(cc.id)).toBe("pending");

    // 反映済みのものをもう一度反映しても、何もしない。
    expect(
      await applyPetitionChangeCandidates(testDb.db, [ca.id])
    ).toMatchObject({ applied: 0, skipped: 1 });
  });

  it("「反映しない」にすると、判断待ちから外れる", async () => {
    const d = await addPublished(4);
    const cd = await addCandidate(d.id, DECIDE);
    expect(await dismissPetitionChangeCandidates(testDb.db, [cd.id])).toBe(1);
    expect(await dismissPetitionChangeCandidates(testDb.db, [cd.id])).toBe(0);
    expect(await candidateStatus(cd.id)).toBe("dismissed");
    expect(
      await findPendingPetitionCandidatesForAdmin(testDb.db, {
        petitionId: d.id,
      })
    ).toEqual([]);
    expect(await findPetition(d.id)).toMatchObject({ result: null });
  });
});
