import { aiQuestionSummaryDrafts, questionSummarySourceTexts } from "@schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type AssemblySession,
  createAssemblySession,
} from "#src/features/assembly-sessions/server/repositories/assembly-session-repository.ts";
import { findPublishedQuestionNotices } from "#src/features/question-notices/server/repositories/question-notice-repository.ts";
import { publishQuestionNotices } from "#src/features/question-notices/server/services/admin-question-notices.ts";
import {
  loadMemberQuestionNotices,
  loadQuestionNoticeListPage,
} from "#src/features/question-notices/server/services/public-question-notice-pages.ts";
import { saveQuestionNoticeImport } from "#src/features/question-notices/server/services/save-question-notice-import.ts";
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
import type {
  MinutesSource,
  QuestionSummaryItem,
} from "../../shared/types/question-summary-values.ts";
import {
  type QuestionSummaryOutput,
  toSummaryItems,
} from "../../shared/utils/question-summary-output.ts";
import type { QuestionSummaryGenerator } from "../question-summary-generator.ts";
import {
  findPublishedQuestionSummaries,
  findQuestionSummaryById,
  publishQuestionSummary,
  replaceQuestionSummaryDraft,
  saveQuestionSummaryDraft,
  unpublishQuestionSummary,
} from "../repositories/question-summary-repository.ts";
import {
  findLatestAiQuestionSummaryDraft,
  findQuestionSummaryRunsForSummary,
  findRecentQuestionSummaryRuns,
  findRunningQuestionSummaryRun,
  summarizeQuestionSummaryUsage,
} from "../repositories/question-summary-run-repository.ts";
import {
  getQuestionSummaryPurgePaths,
  loadAdminQuestionSummary,
  loadSessionSummaryStatuses,
  openQuestionSummary,
} from "./admin-question-summaries.ts";
import { pruneQuestionSummaryDrafts } from "./prune-question-summary-drafts.ts";
import {
  reconcileQuestionSummaryRuns,
  startQuestionSummaryDraft,
} from "./question-summary-runs.ts";
import { runQuestionSummary } from "./run-question-summary.ts";

// 質問の要約の、作成・公開・公開ページ・AI の下書きを、実物の D1 で確かめる。
// LLM は呼ばない（generator を差し替える）。会議録は、テストのために書いた架空の文。

const NOTICE_SOURCE = "https://www.pref.nagano.lg.jp/gikai/hatsugen.html";
const SESSION_SLUG = "2026-11-regular";
const ACTOR = { id: "admin-1", name: "書く人" };

const MINUTES_SOURCE: MinutesSource = {
  title: "令和8年11月定例会 第4号 会議録",
  url: "https://example.com/minutes.pdf",
  pageUrl: "https://example.com/minutes.html",
  pdfPageFrom: 12,
  pdfPageTo: 25,
  checkedOn: "2026-12-11",
};

const MINUTES_TEXT = [
  "○議長（模擬議長男君）次に、例山花子議員。",
  "○5番（例山花子君）架空の森の手入れについて、県の進め方を伺います。",
  "○林務部長（試験次郎君）架空の森につきましては、来年度から間伐の面積を2割増やしてまいります。",
].join("\n");

const ITEMS: QuestionSummaryItem[] = [
  {
    heading: "森の手入れ",
    noticeTopic: "森林の整備について",
    question: "森の手入れをどう進めるかを尋ねた。",
    answers: [
      {
        responder: "林務部長",
        answer: "来年度から間伐する面積を2割増やすと答えた。",
      },
    ],
  },
];

const OUTPUT: QuestionSummaryOutput = {
  items: [
    {
      heading: "森の手入れ",
      noticeTopicNumber: 1,
      question: "森の手入れをどう進めるかを尋ねた。",
      answers: [
        {
          responder: "林務部長",
          answer: "来年度から間伐する面積を2割増やすと答えた。",
        },
      ],
      excerpts: ["来年度から間伐の面積を2割増やしてまいります"],
    },
  ],
  gaps: [],
};

const USAGE = {
  inputTokens: 3_000,
  outputTokens: 800,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  reasoningTokens: 200,
};

function fakeGenerator(
  result: Awaited<ReturnType<QuestionSummaryGenerator["generate"]>>
) {
  const prompts: string[] = [];
  const generator: QuestionSummaryGenerator = {
    modelId: "claude-sonnet-5-5",
    generate: async (prompt) => {
      prompts.push(prompt.prompt);
      return result;
    },
  };
  return { generator, prompts };
}

describe("質問の要約", () => {
  let testDb: TestDb;
  let session: AssemblySession;
  let slugs: Map<string, string>;
  let speakerKey: string;
  let summaryId: number;
  let instanceNumber = 0;

  async function start(now = new Date()) {
    instanceNumber += 1;
    const id = `summary-instance-${instanceNumber}`;
    const result = await startQuestionSummaryDraft(
      testDb.db,
      { summaryId, actor: ACTOR, source: MINUTES_SOURCE, text: MINUTES_TEXT },
      { create: async () => {}, newId: () => id, now }
    );
    return { id, result };
  }

  async function sourceTextCount(): Promise<number> {
    return (await testDb.db.select().from(questionSummarySourceTexts)).length;
  }

  beforeAll(async () => {
    testDb = await createTestDb();
    session = await createAssemblySession(testDb.db, {
      kind: "regular",
      year: 2026,
      month: 11,
      openedOn: "2026-11-26",
      closedOn: "2026-12-11",
      sourceUrl: NOTICE_SOURCE,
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
      sourceUrl: NOTICE_SOURCE,
      entries: [
        {
          kind: "general",
          speakingOn: "2026-12-03",
          speakingOrder: 1,
          speakerName: "例山 花子",
          speakerKana: "れいやま はなこ",
          factionLabel: "見本会",
          topics: ["森林の整備について", "観光について"],
        },
      ],
    });
    expect(
      await publishQuestionNotices(testDb.db, saved.snapshotId)
    ).toMatchObject({ ok: true });
    const published = await findPublishedQuestionNotices(testDb.db, session.id);
    speakerKey = published?.notices[0]?.speakerKey ?? "";
  });

  afterAll(async () => {
    await testDb.dispose();
  });

  it("公開している発言通告の発言者にだけ、要約を作る（2度開いても1つ）", async () => {
    expect(
      await openQuestionSummary(testDb.db, {
        sessionId: session.id,
        kind: "general",
        speakerKey: "no-such-speaker",
      })
    ).toBeNull();
    expect(
      await openQuestionSummary(testDb.db, {
        sessionId: session.id,
        kind: "representative",
        speakerKey,
      })
    ).toBeNull();
    const first = await openQuestionSummary(testDb.db, {
      sessionId: session.id,
      kind: "general",
      speakerKey,
    });
    const second = await openQuestionSummary(testDb.db, {
      sessionId: session.id,
      kind: "general",
      speakerKey,
    });
    expect(first?.id).toBe(second?.id);
    expect(first).toMatchObject({
      speakerName: "例山 花子",
      publishStatus: "draft",
      items: [],
      source: null,
    });
    summaryId = first?.id ?? 0;
    const statuses = await loadSessionSummaryStatuses(testDb.db, session.id);
    expect(statuses.speakers).toHaveLength(1);
    expect(statuses.speakers[0].summary).toMatchObject({
      id: summaryId,
      publishStatus: "draft",
      itemCount: 0,
    });
    expect(statuses.orphans).toEqual([]);
  });

  it("項目か出典がなければ公開しない。版数が違っても公開しない", async () => {
    expect(
      await publishQuestionSummary(testDb.db, {
        id: summaryId,
        checkedRevision: 1,
      })
    ).toEqual({ kind: "incomplete" });
    await saveQuestionSummaryDraft(testDb.db, summaryId, {
      items: ITEMS,
      source: MINUTES_SOURCE,
      origin: "human",
    });
    expect(
      await publishQuestionSummary(testDb.db, {
        id: summaryId,
        checkedRevision: 1,
      })
    ).toEqual({ kind: "stale" });
  });

  it("下書きは、公開ページ用の読み出しに出ない", async () => {
    expect(await findPublishedQuestionSummaries(testDb.db, session.id)).toEqual(
      []
    );
    const page = await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG);
    expect(page?.summaryCount).toBe(0);
    expect(page?.days[0].groups[0].items[0].summary).toBeNull();
    const member = await loadMemberQuestionNotices(
      testDb.db,
      slugs.get("例山") ?? ""
    );
    expect(member[0].summary).toBeNull();
  });

  it("公開すると、発言通告のページと議員のページに、公開した版を出す", async () => {
    expect(
      await publishQuestionSummary(testDb.db, {
        id: summaryId,
        checkedRevision: 2,
      })
    ).toEqual({ kind: "published" });
    const page = await loadQuestionNoticeListPage(testDb.db, SESSION_SLUG);
    expect(page?.summaryCount).toBe(1);
    const summary = page?.days[0].groups[0].items[0].summary;
    expect(summary?.items).toEqual(ITEMS);
    expect(summary?.source.pdfHref).toBe(
      "https://example.com/minutes.pdf#page=12"
    );
    expect(summary?.origin).toBe("human");
    const member = await loadMemberQuestionNotices(
      testDb.db,
      slugs.get("例山") ?? ""
    );
    expect(member[0].summary?.items).toEqual(ITEMS);
  });

  it("公開したあとに保存した直しは、更新するまで公開ページに出ない", async () => {
    await saveQuestionSummaryDraft(testDb.db, summaryId, {
      items: [{ ...ITEMS[0], heading: "森の手入れの進め方" }],
      source: MINUTES_SOURCE,
      origin: "human",
    });
    const [before] = await findPublishedQuestionSummaries(
      testDb.db,
      session.id
    );
    expect(before.items[0].heading).toBe("森の手入れ");
    expect(
      await publishQuestionSummary(testDb.db, {
        id: summaryId,
        checkedRevision: 3,
      })
    ).toEqual({ kind: "updated" });
    const [after] = await findPublishedQuestionSummaries(testDb.db, session.id);
    expect(after.items[0].heading).toBe("森の手入れの進め方");
  });

  it("キャッシュを消すのは、発言通告のページと、結びつけた議員のページ", async () => {
    const data = await loadAdminQuestionSummary(testDb.db, summaryId);
    expect(data).not.toBeNull();
    if (!data) return;
    expect(getQuestionSummaryPurgePaths(data.session, data.notice)).toEqual([
      `/sessions/${SESSION_SLUG}`,
      `/sessions/${SESSION_SLUG}/questions`,
      `/members/${slugs.get("例山")}`,
    ]);
  });

  it("非公開に戻すと、公開ページから消える（2度目は何もしない）", async () => {
    expect(await unpublishQuestionSummary(testDb.db, summaryId)).toBe(true);
    expect(await unpublishQuestionSummary(testDb.db, summaryId)).toBe(false);
    expect(await findPublishedQuestionSummaries(testDb.db, session.id)).toEqual(
      []
    );
    const summary = await findQuestionSummaryById(testDb.db, summaryId);
    expect(summary).toMatchObject({
      publishStatus: "draft",
      publishedItems: null,
      publishedAt: null,
    });
  });

  describe("AI の下書き", () => {
    it("起動すると、実行の記録と会議録の本文を置く。実行中は2つめを起動しない", async () => {
      const { id, result } = await start();
      expect(result).toEqual({ ok: true, workflowInstanceId: id });
      expect(await sourceTextCount()).toBe(1);
      expect(
        await findRunningQuestionSummaryRun(testDb.db, summaryId)
      ).toMatchObject({
        workflowInstanceId: id,
        sourceTextLength: MINUTES_TEXT.length,
      });
      const second = await start();
      expect(second.result).toEqual({ ok: false, reason: "running" });

      // できあがり: 下書きを保存し、会議録の本文を消す。
      const { generator, prompts } = fakeGenerator({
        ok: true,
        output: OUTPUT,
        usage: USAGE,
      });
      const summary = await runQuestionSummary(testDb.db, id, generator);
      expect(summary).toEqual({
        status: "succeeded",
        inputTokens: 3_000,
        outputTokens: 800,
      });
      expect(prompts[0]).toContain("1. 森林の整備について");
      expect(prompts[0]).toContain("<会議録>");
      expect(await sourceTextCount()).toBe(0);
      const draft = await findLatestAiQuestionSummaryDraft(
        testDb.db,
        summaryId
      );
      expect(draft?.items[0]).toMatchObject({
        noticeTopic: "森林の整備について",
        excerpts: [
          { text: "来年度から間伐の面積を2割増やしてまいります", found: true },
        ],
        personalNames: [],
      });
      expect(draft?.run.source).toEqual(MINUTES_SOURCE);
      // もう一度呼んでも、二重には作らない。
      expect((await runQuestionSummary(testDb.db, id, generator)).status).toBe(
        "skipped"
      );
    });

    it("取り込むと、抜き出しを落とした項目と、もとにした会議録の出典で書きかけの版を置き換える", async () => {
      const draft = await findLatestAiQuestionSummaryDraft(
        testDb.db,
        summaryId
      );
      const current = await findQuestionSummaryById(testDb.db, summaryId);
      if (!draft || !current) throw new Error("下書きがあるはず");
      expect(
        await replaceQuestionSummaryDraft(testDb.db, {
          id: summaryId,
          checkedRevision: current.revision - 1,
          items: toSummaryItems(draft.items),
          source: draft.run.source,
        })
      ).toBe(false);
      expect(
        await replaceQuestionSummaryDraft(testDb.db, {
          id: summaryId,
          checkedRevision: current.revision,
          items: toSummaryItems(draft.items),
          source: draft.run.source,
        })
      ).toBe(true);
      const after = await findQuestionSummaryById(testDb.db, summaryId);
      expect(after?.origin).toBe("ai_draft");
      expect(after?.items).toEqual(ITEMS);
      expect(JSON.stringify(after?.items)).not.toContain("excerpts");
      // 公開はしない。
      expect(after?.publishStatus).toBe("draft");
    });

    it("失敗しても会議録の本文を消し、失敗の理由（決まった文）を残す", async () => {
      const { id } = await start();
      const { generator } = fakeGenerator({
        ok: true,
        output: { items: [], gaps: [] },
        usage: USAGE,
      });
      expect((await runQuestionSummary(testDb.db, id, generator)).status).toBe(
        "failed"
      );
      expect(await sourceTextCount()).toBe(0);
      const [latest] = await findQuestionSummaryRunsForSummary(
        testDb.db,
        summaryId
      );
      expect(latest.status).toBe("failed");
      expect(latest.errorMessage).toContain("項目が1つもなかった");
      expect(latest.inputTokens).toBe(3_000);
    });

    it("実行の記録と使った量を、AI の使用量の画面に出す", async () => {
      const runs = await findRecentQuestionSummaryRuns(testDb.db);
      expect(runs).toHaveLength(2);
      expect(runs[0].target).toMatchObject({
        summaryId,
        kind: "general",
        speakerName: "例山 花子",
        session: { kind: "regular", year: 2026, month: 11 },
      });
      const usage = await summarizeQuestionSummaryUsage(
        testDb.db,
        "2000-01-01T00:00:00Z"
      );
      expect(usage).toMatchObject({
        runs: 2,
        inputTokens: 6_000,
        outputTokens: 1_600,
      });
    });

    it("終わらない実行は失敗にし、日数のたった下書きを消す", async () => {
      const { id } = await start();
      await reconcileQuestionSummaryRuns(
        testDb.db,
        async () => ({ status: "errored" }),
        new Date()
      );
      const runs = await findQuestionSummaryRunsForSummary(
        testDb.db,
        summaryId
      );
      expect(runs.find((run) => run.workflowInstanceId === id)?.status).toBe(
        "failed"
      );
      expect(await sourceTextCount()).toBe(0);
      expect(
        (await testDb.db.select().from(aiQuestionSummaryDrafts)).length
      ).toBe(1);
      const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
      expect(await pruneQuestionSummaryDrafts(testDb.db, later)).toBe(1);
      expect(
        await findLatestAiQuestionSummaryDraft(testDb.db, summaryId)
      ).toBeNull();
    });
  });
});
