import { questionSummaries } from "@schema";
import { and, asc, eq, inArray, sql } from "void/db";
import type { QuestionKind } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  MinutesSource,
  QuestionSummaryItem,
  QuestionSummaryOrigin,
} from "../../shared/types/question-summary-values.ts";

/*
 * 一般質問・代表質問の要約（question_summaries）の読み書き。
 * 公開ページ用の読み出し（findPublished…）は、公開している要約の、公開した版だけを返す。
 * 管理画面用（…ForAdmin・findQuestionSummaryById）は、下書きと書きかけの版も返す。
 */

export type QuestionSummary = typeof questionSummaries.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isPublished = eq(questionSummaries.publishStatus, "published");

/** 要約を見分ける鍵（会期・種類・発言者の鍵）。発言通告の版をまたいで変わらない。 */
export type QuestionSummaryKey = {
  sessionId: number;
  kind: QuestionKind;
  speakerKey: string;
};

function byKey(key: QuestionSummaryKey) {
  return and(
    eq(questionSummaries.sessionId, key.sessionId),
    eq(questionSummaries.kind, key.kind),
    eq(questionSummaries.speakerKey, key.speakerKey)
  );
}

/**
 * 管理画面用: 発言者の要約を返す。なければ、空の下書きを作って返す
 * （同時に作られても1つになるよう、一意の索引にぶつかったら何もしない）。
 */
export async function ensureQuestionSummary(
  db: Database,
  input: QuestionSummaryKey & { speakerName: string }
): Promise<QuestionSummary> {
  await db
    .insert(questionSummaries)
    .values({
      sessionId: input.sessionId,
      kind: input.kind,
      speakerKey: input.speakerKey,
      speakerName: input.speakerName,
      items: [],
      source: null,
      origin: "human",
    })
    .onConflictDoNothing();
  const [summary] = await db
    .select()
    .from(questionSummaries)
    .where(byKey(input));
  return summary;
}

/** 管理画面用: 要約（下書きと書きかけの版を含む）。なければ null。 */
export async function findQuestionSummaryById(
  db: Database,
  id: number
): Promise<QuestionSummary | null> {
  const [summary] = await db
    .select()
    .from(questionSummaries)
    .where(eq(questionSummaries.id, id));
  return summary ?? null;
}

/** 管理画面用: 会期の要約（下書きも）。 */
export async function findQuestionSummariesForAdmin(
  db: Database,
  sessionId: number
): Promise<QuestionSummary[]> {
  return db
    .select()
    .from(questionSummaries)
    .where(eq(questionSummaries.sessionId, sessionId))
    .orderBy(asc(questionSummaries.id));
}

/**
 * 書きかけの版を保存する（版数を1増やす）。公開ページは変わらない。
 * 保存した要約を返す。なければ null。
 */
export async function saveQuestionSummaryDraft(
  db: Database,
  id: number,
  version: {
    items: QuestionSummaryItem[];
    source: MinutesSource | null;
    origin: QuestionSummaryOrigin;
  }
): Promise<QuestionSummary | null> {
  const [updated] = await db
    .update(questionSummaries)
    .set({
      items: version.items,
      source: version.source,
      origin: version.origin,
      revision: sql`${questionSummaries.revision} + 1`,
      updatedAt: NOW,
    })
    .where(eq(questionSummaries.id, id))
    .returning();
  return updated ?? null;
}

/**
 * AI の下書きで、書きかけの版を置き換える（どう作ったかは ai_draft、出典は下書きのもとにした会議録）。
 * 見ている間にほかの人が保存していたら（版数が違えば）置き換えず、false を返す。
 */
export async function replaceQuestionSummaryDraft(
  db: Database,
  input: {
    id: number;
    checkedRevision: number;
    items: QuestionSummaryItem[];
    source: MinutesSource;
  }
): Promise<boolean> {
  const updated = await db
    .update(questionSummaries)
    .set({
      items: input.items,
      source: input.source,
      origin: "ai_draft",
      revision: sql`${questionSummaries.revision} + 1`,
      updatedAt: NOW,
    })
    .where(
      and(
        eq(questionSummaries.id, input.id),
        eq(questionSummaries.revision, input.checkedRevision)
      )
    )
    .returning({ id: questionSummaries.id });
  return updated.length > 0;
}

export type PublishQuestionSummaryOutcome =
  | { kind: "published" | "updated" }
  | { kind: "stale" | "not_found" | "incomplete" };

/**
 * 書きかけの版を公開する（公開中なら、公開した版を置き換える）。
 * - 確かめた版数と、いまの版数が違えば公開しない（stale）
 * - 項目がない・会議録の出典がない版は公開しない（incomplete。SQL の条件でも確かめる）
 */
export async function publishQuestionSummary(
  db: Database,
  input: { id: number; checkedRevision: number }
): Promise<PublishQuestionSummaryOutcome> {
  const current = await findQuestionSummaryById(db, input.id);
  if (!current) {
    return { kind: "not_found" };
  }
  if (current.revision !== input.checkedRevision) {
    return { kind: "stale" };
  }
  if (current.items.length === 0 || current.source === null) {
    return { kind: "incomplete" };
  }
  const action =
    current.publishStatus === "published" ? "updated" : "published";
  const updated = await db
    .update(questionSummaries)
    .set({
      publishStatus: "published",
      publishedItems: sql`${questionSummaries.items}`,
      publishedSource: sql`${questionSummaries.source}`,
      publishedOrigin: sql`${questionSummaries.origin}`,
      publishedAt: NOW,
    })
    .where(
      and(
        eq(questionSummaries.id, input.id),
        eq(questionSummaries.revision, input.checkedRevision),
        sql`json_array_length(${questionSummaries.items}) > 0`,
        sql`${questionSummaries.source} is not null`
      )
    )
    .returning({ id: questionSummaries.id });
  return updated.length === 0 ? { kind: "stale" } : { kind: action };
}

/** 非公開（下書き）に戻す。公開した版を消す。公開していなければ何もせず false。 */
export async function unpublishQuestionSummary(
  db: Database,
  id: number
): Promise<boolean> {
  const updated = await db
    .update(questionSummaries)
    .set({
      publishStatus: "draft",
      publishedItems: null,
      publishedSource: null,
      publishedOrigin: null,
      publishedAt: null,
    })
    .where(and(eq(questionSummaries.id, id), isPublished))
    .returning({ id: questionSummaries.id });
  return updated.length > 0;
}

/** 公開ページに出す、公開した版の要約。 */
export type PublishedQuestionSummary = {
  id: number;
  sessionId: number;
  kind: QuestionKind;
  speakerKey: string;
  items: QuestionSummaryItem[];
  source: MinutesSource;
  origin: QuestionSummaryOrigin;
  publishedAt: string;
};

const publishedColumns = {
  id: questionSummaries.id,
  sessionId: questionSummaries.sessionId,
  kind: questionSummaries.kind,
  speakerKey: questionSummaries.speakerKey,
  items: questionSummaries.publishedItems,
  source: questionSummaries.publishedSource,
  origin: questionSummaries.publishedOrigin,
  publishedAt: questionSummaries.publishedAt,
};

function toPublished(row: {
  id: number;
  sessionId: number;
  kind: QuestionKind;
  speakerKey: string;
  items: QuestionSummaryItem[] | null;
  source: MinutesSource | null;
  origin: QuestionSummaryOrigin | null;
  publishedAt: string | null;
}): PublishedQuestionSummary | null {
  if (
    row.items === null ||
    row.source === null ||
    row.origin === null ||
    row.publishedAt === null
  ) {
    return null;
  }
  return {
    ...row,
    items: row.items,
    source: row.source,
    origin: row.origin,
    publishedAt: row.publishedAt,
  };
}

/** 公開ページ用: 会期の、公開している要約（公開した版）。 */
export async function findPublishedQuestionSummaries(
  db: Database,
  sessionId: number
): Promise<PublishedQuestionSummary[]> {
  const rows = await db
    .select(publishedColumns)
    .from(questionSummaries)
    .where(and(eq(questionSummaries.sessionId, sessionId), isPublished))
    .orderBy(asc(questionSummaries.id));
  return rows
    .map(toPublished)
    .filter((row): row is PublishedQuestionSummary => row !== null);
}

/**
 * 公開ページ用: いくつかの会期の、指定した発言者の、公開している要約（議員のページ）。
 * 発言者の鍵は、議員の通告の鍵（同じ議員でも、表記が変われば鍵が変わる）。
 */
export async function findPublishedQuestionSummariesForSpeakers(
  db: Database,
  input: { sessionIds: number[]; speakerKeys: string[] }
): Promise<PublishedQuestionSummary[]> {
  const sessionIds = [...new Set(input.sessionIds)];
  const speakerKeys = [...new Set(input.speakerKeys)];
  if (sessionIds.length === 0 || speakerKeys.length === 0) {
    return [];
  }
  const rows = await db
    .select(publishedColumns)
    .from(questionSummaries)
    .where(
      and(
        inArray(questionSummaries.sessionId, sessionIds.slice(0, 40)),
        inArray(questionSummaries.speakerKey, speakerKeys.slice(0, 40)),
        isPublished
      )
    );
  return rows
    .map(toPublished)
    .filter((row): row is PublishedQuestionSummary => row !== null);
}
