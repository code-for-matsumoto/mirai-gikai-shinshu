import {
  assemblySessions,
  questionNoticeSnapshots,
  questionNotices,
  questionNoticeTopics,
} from "@schema";
import { and, asc, count, desc, eq, inArray, ne, sql } from "void/db";
import type { AssemblySessionKind } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import type { Database } from "#src/lib/database.ts";
import type { QuestionNoticeEntry } from "../../shared/types/question-notice-content.ts";
import type {
  QuestionNoticeSnapshotStatus,
  SpeakerLinkStatus,
} from "../../shared/types/question-notice-values.ts";
import type {
  SpeakerDecision,
  SpeakerLink,
} from "../../shared/utils/speaker-links.ts";

/*
 * 発言通告の版（question_notice_snapshots）と、発言者・質問の項目の読み書き。
 * 公開ページ用の読み出し（findPublished…）は、公開している版（published）だけを読む。
 */

export type QuestionNoticeSnapshot =
  typeof questionNoticeSnapshots.$inferSelect;

/** 版の中の、1人の発言者の通告と質問の項目。 */
export type QuestionNoticeRow = typeof questionNotices.$inferSelect & {
  topics: { id: number; title: string }[];
};

/** 版に書く、議員の結びつけを決めた通告。 */
export type ResolvedQuestionNotice = QuestionNoticeEntry &
  SpeakerLink & { speakerKey: string };

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/** D1 の1つのクエリに渡せる値は100個まで。行を分けて入れる。 */
const MAX_VALUES_PER_STATEMENT = 99;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function insertInChunks<T extends Record<string, unknown>, R>(
  rows: T[],
  insert: (rows: T[]) => Promise<R[]>
): Promise<R[]> {
  if (rows.length === 0) {
    return [];
  }
  const size = Math.max(
    1,
    Math.floor(MAX_VALUES_PER_STATEMENT / Object.keys(rows[0]).length)
  );
  const results: R[] = [];
  for (const part of chunk(rows, size)) {
    results.push(...(await insert(part)));
  }
  return results;
}

/** 会期の版を、新しい順に返す（取り込みで、同じ内容の版があるかを確かめる・管理画面の版の記録）。 */
export async function findQuestionNoticeSnapshotsBySession(
  db: Database,
  sessionId: number,
  limit = 100
): Promise<QuestionNoticeSnapshot[]> {
  return db
    .select()
    .from(questionNoticeSnapshots)
    .where(eq(questionNoticeSnapshots.sessionId, sessionId))
    .orderBy(
      desc(questionNoticeSnapshots.createdAt),
      desc(questionNoticeSnapshots.id)
    )
    .limit(limit);
}

export async function findQuestionNoticeSnapshotById(
  db: Database,
  id: number
): Promise<QuestionNoticeSnapshot | null> {
  const [snapshot] = await db
    .select()
    .from(questionNoticeSnapshots)
    .where(eq(questionNoticeSnapshots.id, id))
    .limit(1);
  return snapshot ?? null;
}

async function findSnapshotByStatus(
  db: Database,
  sessionId: number,
  status: QuestionNoticeSnapshotStatus
): Promise<QuestionNoticeSnapshot | null> {
  const [snapshot] = await db
    .select()
    .from(questionNoticeSnapshots)
    .where(
      and(
        eq(questionNoticeSnapshots.sessionId, sessionId),
        eq(questionNoticeSnapshots.status, status)
      )
    )
    .limit(1);
  return snapshot ?? null;
}

/** 会期の下書きの版（あれば1つ）。 */
export async function findDraftQuestionNoticeSnapshot(
  db: Database,
  sessionId: number
): Promise<QuestionNoticeSnapshot | null> {
  return findSnapshotByStatus(db, sessionId, "draft");
}

/** 会期の、いま公開している版（あれば1つ）。 */
export async function findPublishedQuestionNoticeSnapshot(
  db: Database,
  sessionId: number
): Promise<QuestionNoticeSnapshot | null> {
  return findSnapshotByStatus(db, sessionId, "published");
}

/**
 * 下書きの版を作る。下書きは会期ごとに1つまでなので、前の下書きは先に消しておく。
 * 行の挿入が途中で失敗したら、作りかけの版を消す
 * （初期データの DB でも使うので、D1 にしかない batch は使わない）。
 */
export async function createDraftQuestionNoticeSnapshot(
  db: Database,
  input: {
    sessionId: number;
    sourceUrl: string;
    contentHash: string;
    notices: ResolvedQuestionNotice[];
  }
): Promise<QuestionNoticeSnapshot> {
  const [snapshot] = await db
    .insert(questionNoticeSnapshots)
    .values({
      sessionId: input.sessionId,
      status: "draft",
      contentHash: input.contentHash,
      sourceUrl: input.sourceUrl,
    })
    .returning();
  try {
    const notices = await insertInChunks(
      input.notices.map((notice, index) => ({
        snapshotId: snapshot.id,
        kind: notice.kind,
        speakingOn: notice.speakingOn,
        speakingOrder: notice.speakingOrder,
        speakerName: notice.speakerName,
        speakerKana: notice.speakerKana,
        speakerKey: notice.speakerKey,
        factionLabel: notice.factionLabel,
        memberSlug: notice.memberSlug,
        memberLink: notice.memberLink,
        sortOrder: index,
      })),
      (rows) =>
        db
          .insert(questionNotices)
          .values(rows)
          .returning({ id: questionNotices.id })
    );
    await insertInChunks(
      input.notices.flatMap((notice, index) =>
        notice.topics.map((title, topicIndex) => ({
          noticeId: notices[index].id,
          title,
          sortOrder: topicIndex,
        }))
      ),
      (rows) =>
        db
          .insert(questionNoticeTopics)
          .values(rows)
          .returning({ id: questionNoticeTopics.id })
    );
  } catch (error) {
    await db
      .delete(questionNoticeSnapshots)
      .where(eq(questionNoticeSnapshots.id, snapshot.id));
    throw error;
  }
  return snapshot;
}

/** 下書きの版を消す（発言者と項目の行も消える）。下書きでなければ何もしない。 */
export async function deleteDraftQuestionNoticeSnapshot(
  db: Database,
  id: number
): Promise<void> {
  await db
    .delete(questionNoticeSnapshots)
    .where(
      and(
        eq(questionNoticeSnapshots.id, id),
        eq(questionNoticeSnapshots.status, "draft")
      )
    );
}

/** 県議会のページが、この版と同じだと確かめた日時を記録する（中身は変えない）。 */
export async function touchQuestionNoticeSnapshot(
  db: Database,
  id: number
): Promise<void> {
  await db
    .update(questionNoticeSnapshots)
    .set({ lastConfirmedAt: NOW })
    .where(eq(questionNoticeSnapshots.id, id));
}

/** 版の発言者と質問の項目を、表の順に読む。 */
export async function loadQuestionNotices(
  db: Database,
  snapshotId: number
): Promise<QuestionNoticeRow[]> {
  const notices = await db
    .select()
    .from(questionNotices)
    .where(eq(questionNotices.snapshotId, snapshotId))
    .orderBy(asc(questionNotices.sortOrder));
  return attachTopics(db, notices);
}

async function attachTopics(
  db: Database,
  notices: (typeof questionNotices.$inferSelect)[]
): Promise<QuestionNoticeRow[]> {
  const topicsByNotice = new Map<number, { id: number; title: string }[]>();
  for (const ids of chunk(
    notices.map((notice) => notice.id),
    MAX_VALUES_PER_STATEMENT
  )) {
    const topics = await db
      .select({
        id: questionNoticeTopics.id,
        noticeId: questionNoticeTopics.noticeId,
        title: questionNoticeTopics.title,
      })
      .from(questionNoticeTopics)
      .where(inArray(questionNoticeTopics.noticeId, ids))
      .orderBy(asc(questionNoticeTopics.sortOrder));
    for (const topic of topics) {
      const list = topicsByNotice.get(topic.noticeId) ?? [];
      list.push({ id: topic.id, title: topic.title });
      topicsByNotice.set(topic.noticeId, list);
    }
  }
  return notices.map((notice) => ({
    ...notice,
    topics: topicsByNotice.get(notice.id) ?? [],
  }));
}

/**
 * 発言者の鍵ごとに、管理者がいちばん最近決めたこと（議員を選んだ・結びつけない）。
 * どの会期・どの版で決めたものでも使う（同じ表記の氏名は、次の定例会にも出るため）。
 */
export async function findSpeakerDecisions(
  db: Database,
  speakerKeys: string[]
): Promise<SpeakerDecision[]> {
  const latest = new Map<string, SpeakerDecision>();
  for (const keys of chunk([...new Set(speakerKeys)], 90)) {
    const rows = await db
      .select({
        speakerKey: questionNotices.speakerKey,
        memberSlug: questionNotices.memberSlug,
        memberLink: questionNotices.memberLink,
      })
      .from(questionNotices)
      .where(
        and(
          inArray(questionNotices.speakerKey, keys),
          inArray(questionNotices.memberLink, ["manual", "unlinked"])
        )
      )
      .orderBy(desc(questionNotices.id));
    for (const row of rows) {
      if (!latest.has(row.speakerKey)) {
        latest.set(row.speakerKey, {
          speakerKey: row.speakerKey,
          memberSlug: row.memberSlug,
          memberLink: row.memberLink as "manual" | "unlinked",
        });
      }
    }
  }
  return [...latest.values()];
}

/**
 * 下書きの版の、同じ発言者（鍵）の通告の結びつけを変える。名簿と一致したもの（roster）は変えない。
 * 下書きでなければ何もせず 0 を返す（公開した版は書き換えない）。
 */
export async function updateDraftSpeakerLink(
  db: Database,
  input: {
    snapshotId: number;
    speakerKey: string;
    link: { memberSlug: string | null; memberLink: SpeakerLinkStatus };
  }
): Promise<number> {
  const updated = await db
    .update(questionNotices)
    .set({
      memberSlug: input.link.memberSlug,
      memberLink: input.link.memberLink,
    })
    .where(
      and(
        eq(questionNotices.snapshotId, input.snapshotId),
        eq(questionNotices.speakerKey, input.speakerKey),
        ne(questionNotices.memberLink, "roster"),
        sql`exists (select 1 from question_notice_snapshots as s where s.id = ${input.snapshotId} and s.status = 'draft')`
      )
    )
    .returning({ id: questionNotices.id });
  return updated.length;
}

/** 下書きの版の、確認待ちの通告。 */
export async function findPendingQuestionNotices(
  db: Database,
  snapshotId: number
): Promise<(typeof questionNotices.$inferSelect)[]> {
  return db
    .select()
    .from(questionNotices)
    .where(
      and(
        eq(questionNotices.snapshotId, snapshotId),
        eq(questionNotices.memberLink, "pending")
      )
    )
    .orderBy(asc(questionNotices.sortOrder));
}

export type PublishQuestionNoticesResult =
  | { ok: true; sessionId: number; previousId: number | null }
  | { ok: false; reason: "not_found" | "pending_speakers" };

/**
 * 下書きの版を公開する。同じ会期で公開していた版は「新しい版に交代」にする。
 * 確認待ちの発言者が残っていれば公開しない。2つの書き込みは1回の batch で行い、
 * SQL の条件でも、下書きであることと確認待ちがないことを確かめる（同時に操作されたときのため）。
 */
export async function publishDraftQuestionNoticeSnapshot(
  db: Database,
  id: number
): Promise<PublishQuestionNoticesResult> {
  const snapshot = await findQuestionNoticeSnapshotById(db, id);
  if (!snapshot || snapshot.status !== "draft") {
    return { ok: false, reason: "not_found" };
  }
  const pending = await findPendingQuestionNotices(db, id);
  if (pending.length > 0) {
    return { ok: false, reason: "pending_speakers" };
  }
  const previous = await findPublishedQuestionNoticeSnapshot(
    db,
    snapshot.sessionId
  );
  const publishable = sql`not exists (select 1 from question_notices as n where n.snapshot_id = ${id} and n.member_link = 'pending')`;
  const [, published] = await db.batch([
    db
      .update(questionNoticeSnapshots)
      .set({ status: "superseded", endedAt: NOW })
      .where(
        and(
          eq(questionNoticeSnapshots.sessionId, snapshot.sessionId),
          eq(questionNoticeSnapshots.status, "published"),
          sql`exists (select 1 from question_notice_snapshots as d where d.id = ${id} and d.status = 'draft')`,
          publishable
        )
      ),
    db
      .update(questionNoticeSnapshots)
      .set({ status: "published", publishedAt: NOW })
      .where(
        and(
          eq(questionNoticeSnapshots.id, id),
          eq(questionNoticeSnapshots.status, "draft"),
          publishable
        )
      )
      .returning({ id: questionNoticeSnapshots.id }),
  ]);
  if (published.length === 0) {
    return { ok: false, reason: "not_found" };
  }
  return {
    ok: true,
    sessionId: snapshot.sessionId,
    previousId: previous?.id ?? null,
  };
}

/** 公開している版を非公開に戻す。公開していなければ何もせず false。 */
export async function withdrawPublishedQuestionNoticeSnapshot(
  db: Database,
  id: number
): Promise<boolean> {
  const updated = await db
    .update(questionNoticeSnapshots)
    .set({ status: "withdrawn", endedAt: NOW })
    .where(
      and(
        eq(questionNoticeSnapshots.id, id),
        eq(questionNoticeSnapshots.status, "published")
      )
    )
    .returning({ id: questionNoticeSnapshots.id });
  return updated.length > 0;
}

/** 下書きの版を「公開しない」にする。下書きでなければ何もせず false。 */
export async function discardDraftQuestionNoticeSnapshot(
  db: Database,
  id: number
): Promise<boolean> {
  const updated = await db
    .update(questionNoticeSnapshots)
    .set({ status: "discarded", endedAt: NOW })
    .where(
      and(
        eq(questionNoticeSnapshots.id, id),
        eq(questionNoticeSnapshots.status, "draft")
      )
    )
    .returning({ id: questionNoticeSnapshots.id });
  return updated.length > 0;
}

/** 公開ページ用: 会期の、公開している版と発言者。公開していなければ null。 */
export async function findPublishedQuestionNotices(
  db: Database,
  sessionId: number
): Promise<{
  snapshot: QuestionNoticeSnapshot;
  notices: QuestionNoticeRow[];
} | null> {
  const snapshot = await findPublishedQuestionNoticeSnapshot(db, sessionId);
  if (!snapshot) {
    return null;
  }
  return { snapshot, notices: await loadQuestionNotices(db, snapshot.id) };
}

/** 公開ページ用: 会期の、公開している版の発言者の数（会期のページのリンクに使う。なければ 0）。 */
export async function countPublishedQuestionNotices(
  db: Database,
  sessionId: number
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(questionNotices)
    .innerJoin(
      questionNoticeSnapshots,
      eq(questionNotices.snapshotId, questionNoticeSnapshots.id)
    )
    .where(
      and(
        eq(questionNoticeSnapshots.sessionId, sessionId),
        eq(questionNoticeSnapshots.status, "published")
      )
    );
  return row?.value ?? 0;
}

export type MemberQuestionNoticeRow = QuestionNoticeRow & {
  session: {
    id: number;
    kind: AssemblySessionKind;
    year: number;
    month: number;
  };
  lastConfirmedAt: string;
  sourceUrl: string;
};

/**
 * 公開ページ用: その議員の、公開している版の通告（新しい会期から）。議員のページに出す。
 */
export async function findPublishedQuestionNoticesForMember(
  db: Database,
  memberSlug: string
): Promise<MemberQuestionNoticeRow[]> {
  const rows = await db
    .select({
      notice: questionNotices,
      session: {
        id: assemblySessions.id,
        kind: assemblySessions.kind,
        year: assemblySessions.year,
        month: assemblySessions.month,
      },
      lastConfirmedAt: questionNoticeSnapshots.lastConfirmedAt,
      sourceUrl: questionNoticeSnapshots.sourceUrl,
    })
    .from(questionNotices)
    .innerJoin(
      questionNoticeSnapshots,
      eq(questionNotices.snapshotId, questionNoticeSnapshots.id)
    )
    .innerJoin(
      assemblySessions,
      eq(questionNoticeSnapshots.sessionId, assemblySessions.id)
    )
    .where(
      and(
        eq(questionNotices.memberSlug, memberSlug),
        eq(questionNoticeSnapshots.status, "published")
      )
    )
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      asc(questionNotices.sortOrder)
    );
  const withTopics = await attachTopics(
    db,
    rows.map((row) => row.notice)
  );
  return withTopics.map((notice, index) => ({
    ...notice,
    session: rows[index].session,
    lastConfirmedAt: rows[index].lastConfirmedAt,
    sourceUrl: rows[index].sourceUrl,
  }));
}

export type QuestionNoticeSessionSummary = {
  session: typeof assemblySessions.$inferSelect;
  draft: {
    id: number;
    createdAt: string;
    notices: number;
    pending: number;
  } | null;
  published: {
    id: number;
    publishedAt: string | null;
    lastConfirmedAt: string;
    notices: number;
  } | null;
};

/** 管理画面用: 下書きか公開している版のある会期と、その版の数（新しい会期から）。 */
export async function findQuestionNoticeSessionsForAdmin(
  db: Database
): Promise<QuestionNoticeSessionSummary[]> {
  const snapshots = await db
    .select({
      snapshot: questionNoticeSnapshots,
      session: assemblySessions,
    })
    .from(questionNoticeSnapshots)
    .innerJoin(
      assemblySessions,
      eq(questionNoticeSnapshots.sessionId, assemblySessions.id)
    )
    .where(inArray(questionNoticeSnapshots.status, ["draft", "published"]))
    .orderBy(desc(assemblySessions.year), desc(assemblySessions.month));
  if (snapshots.length === 0) {
    return [];
  }
  const counts = await db
    .select({
      snapshotId: questionNotices.snapshotId,
      notices: count(),
      pending: sql<number>`sum(case when ${questionNotices.memberLink} = 'pending' then 1 else 0 end)`,
    })
    .from(questionNotices)
    .where(
      inArray(
        questionNotices.snapshotId,
        snapshots.map((row) => row.snapshot.id)
      )
    )
    .groupBy(questionNotices.snapshotId);
  const countOf = new Map(counts.map((row) => [row.snapshotId, row]));
  const bySession = new Map<number, QuestionNoticeSessionSummary>();
  for (const { snapshot, session } of snapshots) {
    const summary = bySession.get(session.id) ?? {
      session,
      draft: null,
      published: null,
    };
    const counted = countOf.get(snapshot.id);
    if (snapshot.status === "draft") {
      summary.draft = {
        id: snapshot.id,
        createdAt: snapshot.createdAt,
        notices: counted?.notices ?? 0,
        pending: Number(counted?.pending ?? 0),
      };
    } else {
      summary.published = {
        id: snapshot.id,
        publishedAt: snapshot.publishedAt,
        lastConfirmedAt: snapshot.lastConfirmedAt,
        notices: counted?.notices ?? 0,
      };
    }
    bySession.set(session.id, summary);
  }
  return [...bySession.values()];
}
