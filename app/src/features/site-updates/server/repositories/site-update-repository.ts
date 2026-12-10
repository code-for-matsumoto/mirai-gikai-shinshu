import {
  assemblySessions,
  billExplanationPublishEvents,
  billExplanations,
  bills,
  corrections,
} from "@schema";
import { and, count, desc, eq, inArray, isNotNull, or, sql } from "void/db";
import type { BillResult } from "#src/features/bills/shared/types/bill-values.ts";
import type { Database } from "#src/lib/database.ts";
import type {
  BillPublicationGroupRow,
  BillResultGroupRow,
  CorrectionRow,
  ExplanationEventRow,
} from "../../shared/utils/site-update-entries.ts";

/*
 * 更新情報（フィードとトップの「最近の更新」）の読み出し。公開ページ用なので、
 * 公開している議案・公開している解説のものだけを返す（下書き・非公開に戻したものは返さない）。
 * 訂正の記録は、訂正の履歴のページ（/corrections）にすべて出しているので、すべて返す。
 */

const billIsPublished = eq(bills.publishStatus, "published");

/** 公開した時刻。公開した時刻の記録がない（列を足す前の）行は、最後に更新した時刻で代える。 */
const billPublishedAt = sql<string>`coalesce(${bills.publishedAt}, ${bills.updatedAt})`;

/** 議決結果が公開ページに出た時刻。公開した時刻と、公開中に結果を書いた時刻の遅い方。 */
const billResultShownAt = sql<string>`max(${billPublishedAt}, coalesce(${bills.resultUpdatedAt}, ''))`;

/**
 * 議決結果の会期と議決日の組の数の上限。結果ごとの件数を数えるクエリに、組ごとに2つの値を渡す
 * （D1 の1つのクエリに渡せる値は100個まで）。
 */
const MAX_RESULT_GROUPS = 40;

const sessionColumns = {
  kind: assemblySessions.kind,
  year: assemblySessions.year,
  month: assemblySessions.month,
};

/**
 * 解説の公開・更新の履歴を、新しい順に limit 件まで返す。
 * いま公開している議案の、いま公開している解説のものだけ。見出しと要約は、
 * いま公開している版を返す（前に公開していた版の文は出さない）。
 */
export async function findRecentExplanationEvents(
  db: Database,
  limit: number
): Promise<ExplanationEventRow[]> {
  const rows = await db
    .select({
      eventId: billExplanationPublishEvents.id,
      explanationId: billExplanations.id,
      action: billExplanationPublishEvents.action,
      occurredAt: billExplanationPublishEvents.occurredAt,
      level: billExplanations.level,
      headline: billExplanations.publishedHeadline,
      summary: billExplanations.publishedSummary,
      bill: {
        title: bills.title,
        numberSeries: bills.numberSeries,
        number: bills.number,
      },
      session: sessionColumns,
    })
    .from(billExplanationPublishEvents)
    .innerJoin(
      billExplanations,
      eq(billExplanationPublishEvents.explanationId, billExplanations.id)
    )
    .innerJoin(bills, eq(billExplanations.billId, bills.id))
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(
      and(
        eq(billExplanations.publishStatus, "published"),
        billIsPublished,
        inArray(billExplanationPublishEvents.action, ["published", "updated"])
      )
    )
    .orderBy(
      desc(billExplanationPublishEvents.occurredAt),
      desc(billExplanationPublishEvents.id)
    )
    .limit(limit);
  return rows.flatMap((row) =>
    row.action === "unpublished"
      ? []
      : [
          {
            ...row,
            action: row.action,
            headline: row.headline ?? "",
            summary: row.summary ?? "",
          },
        ]
  );
}

/**
 * 公開中の議案を、会期と、公開した日（日本時間）ごとに数える。
 * 最後に公開した時刻の新しい順に limit 件まで。
 */
export async function findRecentBillPublicationGroups(
  db: Database,
  limit: number
): Promise<BillPublicationGroupRow[]> {
  const publishedOn = sql<string>`date(${billPublishedAt}, '+9 hours')`;
  const latest = sql<string>`max(${billPublishedAt})`;
  const rows = await db
    .select({
      ...sessionColumns,
      publishedOn,
      count: count(),
      updatedAt: latest,
    })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(billIsPublished)
    .groupBy(bills.sessionId, publishedOn)
    .orderBy(desc(latest), desc(bills.sessionId))
    .limit(limit);
  return rows.map(({ kind, year, month, ...rest }) => ({
    session: { kind, year, month },
    ...rest,
  }));
}

/**
 * 公開中の議案の議決結果を、会期と議決日ごとにまとめる。
 * 結果が公開ページに出た時刻の新しい順に limit 件まで。
 */
export async function findRecentBillResultGroups(
  db: Database,
  limit: number
): Promise<BillResultGroupRow[]> {
  const latest = sql<string>`max(${billResultShownAt})`;
  const groups = await db
    .select({
      sessionId: bills.sessionId,
      ...sessionColumns,
      decidedOn: sql<string>`${bills.decidedOn}`,
      updatedAt: latest,
    })
    .from(bills)
    .innerJoin(assemblySessions, eq(bills.sessionId, assemblySessions.id))
    .where(and(billIsPublished, isNotNull(bills.decidedOn)))
    .groupBy(bills.sessionId, bills.decidedOn)
    .orderBy(desc(latest), desc(bills.sessionId))
    .limit(Math.min(limit, MAX_RESULT_GROUPS));
  if (groups.length === 0) {
    return [];
  }
  // 結果ごとの件数。
  const breakdown = await db
    .select({
      sessionId: bills.sessionId,
      decidedOn: sql<string>`${bills.decidedOn}`,
      result: sql<BillResult>`${bills.result}`,
      count: count(),
    })
    .from(bills)
    .where(
      and(
        billIsPublished,
        isNotNull(bills.result),
        or(
          ...groups.map((group) =>
            and(
              eq(bills.sessionId, group.sessionId),
              eq(bills.decidedOn, group.decidedOn)
            )
          )
        )
      )
    )
    .groupBy(bills.sessionId, bills.decidedOn, bills.result);
  return groups.map(
    ({ sessionId, kind, year, month, decidedOn, updatedAt }) => ({
      session: { kind, year, month },
      decidedOn,
      updatedAt,
      results: breakdown
        .filter(
          (item) => item.sessionId === sessionId && item.decidedOn === decidedOn
        )
        .map(({ result, count }) => ({ result, count })),
    })
  );
}

/** 訂正の記録を、足した時刻の新しい順に limit 件まで返す。 */
export async function findRecentCorrections(
  db: Database,
  limit: number
): Promise<CorrectionRow[]> {
  return db
    .select({
      id: corrections.id,
      pageTitle: corrections.pageTitle,
      summary: corrections.summary,
      createdAt: corrections.createdAt,
    })
    .from(corrections)
    .orderBy(desc(corrections.createdAt), desc(corrections.id))
    .limit(limit);
}
