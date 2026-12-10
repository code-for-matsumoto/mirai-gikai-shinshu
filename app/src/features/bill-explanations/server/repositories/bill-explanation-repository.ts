import {
  billExplanationPublishEvents,
  billExplanations,
  billPreviewTokens,
} from "@schema";
import { and, desc, eq, inArray, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type {
  ExplanationLevel,
  ExplanationOrigin,
  ExplanationPublishAction,
  ExplanationSource,
} from "../../shared/types/bill-explanation-values.ts";

/*
 * 議案の解説・公開の履歴・プレビュー用のトークンの読み書き。
 *
 * 公開ページ用の読み出し（findPublished…）は、公開した版だけを返す。書きかけの版や、
 * 下書きの解説は返さない。管理画面とプレビュー用の読み出し（…ForAdmin）は、書きかけの版を返す。
 */

export type BillExplanation = typeof billExplanations.$inferSelect;

/** 解説の1つの版（見出し・要約・本文・作り方・出典）。 */
export type ExplanationVersion = {
  headline: string;
  summary: string;
  body: string;
  origin: ExplanationOrigin;
  sources: ExplanationSource[];
};

/** 公開ページに出す、公開した版。 */
export type PublishedExplanation = ExplanationVersion & {
  level: ExplanationLevel;
  /** 初めて公開した日時。 */
  firstPublishedAt: string;
  /** 公開した版を最後に写した日時。 */
  publishedAt: string;
};

/** 公開の操作をした管理者。 */
export type ExplanationActor = { id: string; name: string };

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isPublished = eq(billExplanations.publishStatus, "published");

function byBillAndLevel(billId: number, level: ExplanationLevel) {
  return and(
    eq(billExplanations.billId, billId),
    eq(billExplanations.level, level)
  );
}

/** 公開ページ用。議案の解説のうち、公開したものの公開した版だけを返す。 */
export async function findPublishedExplanations(
  db: Database,
  billId: number
): Promise<PublishedExplanation[]> {
  const rows = await db
    .select({
      level: billExplanations.level,
      headline: billExplanations.publishedHeadline,
      summary: billExplanations.publishedSummary,
      body: billExplanations.publishedBody,
      origin: billExplanations.publishedOrigin,
      sources: billExplanations.publishedSources,
      firstPublishedAt: billExplanations.firstPublishedAt,
      publishedAt: billExplanations.publishedAt,
    })
    .from(billExplanations)
    .where(and(eq(billExplanations.billId, billId), isPublished));
  // 公開しているときは、公開した版がそろっている（CHECK 制約）。
  return rows.flatMap((row) =>
    row.headline !== null &&
    row.summary !== null &&
    row.body !== null &&
    row.origin !== null &&
    row.sources !== null &&
    row.firstPublishedAt !== null &&
    row.publishedAt !== null
      ? [
          {
            level: row.level,
            headline: row.headline,
            summary: row.summary,
            body: row.body,
            origin: row.origin,
            sources: row.sources,
            firstPublishedAt: row.firstPublishedAt,
            publishedAt: row.publishedAt,
          },
        ]
      : []
  );
}

/** 一覧に出す、公開した版の見出しと要約。 */
export type PublishedExplanationDigest = {
  billId: number;
  level: ExplanationLevel;
  headline: string;
  summary: string;
};

/**
 * 公開ページ用。議案ごとの、公開した解説の公開した版の見出しと要約
 * （トップの「注目の議案」と検索の結果に出す）。書きかけの版は返さない。
 * 議案の id は80件まで（D1 の1つのクエリに渡せる値は100個まで）。
 */
export async function findPublishedExplanationDigests(
  db: Database,
  billIds: number[]
): Promise<PublishedExplanationDigest[]> {
  const ids = [...new Set(billIds)].slice(0, 80);
  if (ids.length === 0) {
    return [];
  }
  const rows = await db
    .select({
      billId: billExplanations.billId,
      level: billExplanations.level,
      headline: billExplanations.publishedHeadline,
      summary: billExplanations.publishedSummary,
    })
    .from(billExplanations)
    .where(and(inArray(billExplanations.billId, ids), isPublished));
  return rows.flatMap((row) =>
    row.headline !== null && row.summary !== null
      ? [
          {
            billId: row.billId,
            level: row.level,
            headline: row.headline,
            summary: row.summary,
          },
        ]
      : []
  );
}

/** 管理画面・プレビュー用。議案の解説を、下書きも含めて返す（書きかけの版つき）。 */
export async function findExplanationsForAdmin(
  db: Database,
  billId: number
): Promise<BillExplanation[]> {
  return db
    .select()
    .from(billExplanations)
    .where(eq(billExplanations.billId, billId))
    .orderBy(billExplanations.id);
}

/** 管理画面用。議案の、ある詳しさの解説を返す。まだなければ null。 */
export async function findExplanationForAdmin(
  db: Database,
  billId: number,
  level: ExplanationLevel
): Promise<BillExplanation | null> {
  const [row] = await db
    .select()
    .from(billExplanations)
    .where(byBillAndLevel(billId, level));
  return row ?? null;
}

/**
 * 書きかけの版を保存する。まだなければ下書きで作る。
 * 公開している解説でも、公開した版は変えない（公開ページは変わらない）。
 */
export async function saveExplanationDraft(
  db: Database,
  billId: number,
  level: ExplanationLevel,
  version: ExplanationVersion
): Promise<BillExplanation> {
  const [row] = await db
    .insert(billExplanations)
    .values({ billId, level, ...version })
    .onConflictDoUpdate({
      target: [billExplanations.billId, billExplanations.level],
      set: {
        ...version,
        revision: sql`${billExplanations.revision} + 1`,
        updatedAt: NOW,
      },
    })
    .returning();
  return row;
}

/**
 * 書きかけの版を、渡した版で置き換える（AI の下書きを取り込むとき）。
 * checkedRevision は、置き換える前に見た書きかけの版の版数（まだ解説がなければ 0）。
 * 見ている間にほかの人が保存していたら（版数が違う・先に作られた）、置き換えずに false を返す
 * （確かめていない人の書きかけを、黙って上書きしないため）。公開した版は変えない。
 */
export async function replaceExplanationDraft(
  db: Database,
  input: {
    billId: number;
    level: ExplanationLevel;
    version: ExplanationVersion;
    checkedRevision: number;
  }
): Promise<boolean> {
  if (input.checkedRevision === 0) {
    const inserted = await db
      .insert(billExplanations)
      .values({ billId: input.billId, level: input.level, ...input.version })
      .onConflictDoNothing({
        target: [billExplanations.billId, billExplanations.level],
      })
      .returning({ id: billExplanations.id });
    return inserted.length > 0;
  }
  const updated = await db
    .update(billExplanations)
    .set({
      ...input.version,
      revision: sql`${billExplanations.revision} + 1`,
      updatedAt: NOW,
    })
    .where(
      and(
        byBillAndLevel(input.billId, input.level),
        eq(billExplanations.revision, input.checkedRevision)
      )
    )
    .returning({ id: billExplanations.id });
  return updated.length > 0;
}

export type PublishOutcome =
  | { kind: "published" | "updated" }
  | { kind: "stale" | "not_found" };

/**
 * 書きかけの版を公開する（公開した版に写す）。公開の履歴に1行足す。
 * checkedRevision は、公開の前に確かめた書きかけの版の版数。いまの版数と違えば
 * （確かめているあいだにほかの人が保存した）、公開せずに stale を返す。
 * 履歴の追加と公開は、1回の batch で、どちらも版数の条件つきで行う。
 */
export async function publishExplanation(
  db: Database,
  input: {
    billId: number;
    level: ExplanationLevel;
    checkedRevision: number;
    actor: ExplanationActor;
  }
): Promise<PublishOutcome> {
  const current = await findExplanationForAdmin(db, input.billId, input.level);
  if (!current) {
    return { kind: "not_found" };
  }
  if (current.revision !== input.checkedRevision) {
    return { kind: "stale" };
  }
  const action: ExplanationPublishAction =
    current.publishStatus === "published" ? "updated" : "published";
  const matches = and(
    eq(billExplanations.id, current.id),
    eq(billExplanations.revision, input.checkedRevision)
  );
  const [, updated] = await db.batch([
    db.insert(billExplanationPublishEvents).select(
      db
        .select({
          // 履歴の表の列と同じ順に並べる（id は DB が振る）。
          id: sql`null`.as("id"),
          explanationId: billExplanations.id,
          action: sql`${action}`.as("action"),
          actorUserId: sql`${input.actor.id}`.as("actor_user_id"),
          actorName: sql`${input.actor.name}`.as("actor_name"),
          occurredAt: sql`${NOW}`.as("occurred_at"),
          headline: billExplanations.headline,
          summary: billExplanations.summary,
          body: billExplanations.body,
          origin: billExplanations.origin,
          sources: billExplanations.sources,
        })
        .from(billExplanations)
        .where(matches)
    ),
    db
      .update(billExplanations)
      .set({
        publishStatus: "published",
        publishedHeadline: sql`${billExplanations.headline}`,
        publishedSummary: sql`${billExplanations.summary}`,
        publishedBody: sql`${billExplanations.body}`,
        publishedOrigin: sql`${billExplanations.origin}`,
        publishedSources: sql`${billExplanations.sources}`,
        publishedAt: NOW,
        firstPublishedAt: sql`coalesce(${billExplanations.firstPublishedAt}, ${NOW})`,
      })
      .where(matches)
      .returning({ id: billExplanations.id }),
  ]);
  return updated.length === 0 ? { kind: "stale" } : { kind: action };
}

/**
 * 非公開（下書き）に戻す。公開した版を消し、公開の履歴に1行足す。
 * 公開していなければ何もせず、false を返す。書きかけの版は残す。
 */
export async function unpublishExplanation(
  db: Database,
  input: { billId: number; level: ExplanationLevel; actor: ExplanationActor }
): Promise<boolean> {
  const matches = and(byBillAndLevel(input.billId, input.level), isPublished);
  const [, updated] = await db.batch([
    db.insert(billExplanationPublishEvents).select(
      db
        .select({
          // 履歴の表の列と同じ順に並べる（id は DB が振る）。
          id: sql`null`.as("id"),
          explanationId: billExplanations.id,
          action: sql`${"unpublished"}`.as("action"),
          actorUserId: sql`${input.actor.id}`.as("actor_user_id"),
          actorName: sql`${input.actor.name}`.as("actor_name"),
          occurredAt: sql`${NOW}`.as("occurred_at"),
          headline: sql`null`.as("headline"),
          summary: sql`null`.as("summary"),
          body: sql`null`.as("body"),
          origin: sql`null`.as("origin"),
          sources: sql`null`.as("sources"),
        })
        .from(billExplanations)
        .where(matches)
    ),
    db
      .update(billExplanations)
      .set({
        publishStatus: "draft",
        publishedHeadline: null,
        publishedSummary: null,
        publishedBody: null,
        publishedOrigin: null,
        publishedSources: null,
        publishedAt: null,
      })
      .where(matches)
      .returning({ id: billExplanations.id }),
  ]);
  return updated.length > 0;
}

/** 公開の履歴の1行（管理画面に出す）。 */
export type ExplanationPublishEvent = {
  id: number;
  level: ExplanationLevel;
  action: ExplanationPublishAction;
  actorName: string;
  occurredAt: string;
};

/** 管理画面用。議案の解説の公開の履歴を、新しい順に返す。 */
export async function findPublishEventsForAdmin(
  db: Database,
  billId: number
): Promise<ExplanationPublishEvent[]> {
  return db
    .select({
      id: billExplanationPublishEvents.id,
      level: billExplanations.level,
      action: billExplanationPublishEvents.action,
      actorName: billExplanationPublishEvents.actorName,
      occurredAt: billExplanationPublishEvents.occurredAt,
    })
    .from(billExplanationPublishEvents)
    .innerJoin(
      billExplanations,
      eq(billExplanationPublishEvents.explanationId, billExplanations.id)
    )
    .where(eq(billExplanations.billId, billId))
    .orderBy(
      desc(billExplanationPublishEvents.occurredAt),
      desc(billExplanationPublishEvents.id)
    );
}

/** 議案のプレビュー用のトークン。なければ null。 */
export async function findPreviewToken(
  db: Database,
  billId: number
): Promise<string | null> {
  const [row] = await db
    .select({ token: billPreviewTokens.token })
    .from(billPreviewTokens)
    .where(eq(billPreviewTokens.billId, billId));
  return row?.token ?? null;
}

/** プレビュー用のトークンを、渡したものに置き換える（前の URL は使えなくなる）。 */
export async function replacePreviewToken(
  db: Database,
  billId: number,
  token: string
): Promise<void> {
  await db
    .insert(billPreviewTokens)
    .values({ billId, token })
    .onConflictDoUpdate({
      target: billPreviewTokens.billId,
      set: { token, createdAt: NOW },
    });
}

/** プレビュー用のトークンを消す（プレビューできなくする）。 */
export async function deletePreviewToken(
  db: Database,
  billId: number
): Promise<void> {
  await db
    .delete(billPreviewTokens)
    .where(eq(billPreviewTokens.billId, billId));
}

/** トークンから議案の ID を引く。ないトークンなら null。 */
export async function findBillIdByPreviewToken(
  db: Database,
  token: string
): Promise<number | null> {
  const [row] = await db
    .select({ billId: billPreviewTokens.billId })
    .from(billPreviewTokens)
    .where(eq(billPreviewTokens.token, token));
  return row?.billId ?? null;
}
