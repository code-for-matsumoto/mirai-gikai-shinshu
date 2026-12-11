import {
  assemblySessions,
  billExplanations,
  billInterviews,
  bills,
  interviewResponses,
  interviewSettings,
} from "@schema";
import { and, desc, eq, sql } from "void/db";
import { toDbTimestamp } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import { BILL_NUMBER_SERIES } from "#src/features/bills/shared/types/bill-values.ts";
import type { BillPathSource } from "#src/features/bills/shared/utils/public-bill-paths.ts";
import type { Database } from "#src/lib/database.ts";
import type { InterviewStatus } from "../../shared/types/interview-values.ts";
import {
  MAX_INTERVIEW_PILLARS,
  MIN_INTERVIEW_PILLARS,
} from "../../shared/utils/interview-settings.ts";

/*
 * AI インタビューの、議案ごとの設定（bill_interviews）と、サイト全体の受け付けの設定
 * （interview_settings）。
 * 公開ページ用の読み出し（findOpenInterviewForPublic）は、開いているインタビューの、
 * 公開ページに要る値だけを返す。回答（interview_responses）は、ここでは読まない。
 */

export type BillInterview = typeof billInterviews.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isPublishedBill = eq(bills.publishStatus, "published");
/** 公開している解説が1つでもある議案。 */
const hasPublishedExplanation = sql`exists (
  select 1 from ${billExplanations}
  where ${billExplanations.billId} = ${bills.id}
    and ${billExplanations.publishStatus} = 'published'
)`;

/** 番号の区分を、県議会のページと同じ順に並べる式。 */
const seriesOrder = sql`case ${bills.numberSeries} ${sql.join(
  BILL_NUMBER_SERIES.map((series, index) => sql`when ${series} then ${index}`),
  sql` `
)} end`;

// --- サイト全体の受け付け ---

/** サイト全体で受け付けているか。設定の行がなければ、受け付けているとみなす。 */
export async function isInterviewIntakeAccepting(
  db: Database
): Promise<boolean> {
  const [row] = await db
    .select({ accepting: interviewSettings.accepting })
    .from(interviewSettings)
    .where(eq(interviewSettings.id, 1));
  return row?.accepting ?? true;
}

/** サイト全体の受け付けの設定と、最後に変えた日時・管理者。 */
export async function findInterviewIntakeSetting(db: Database): Promise<{
  accepting: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}> {
  const [row] = await db
    .select()
    .from(interviewSettings)
    .where(eq(interviewSettings.id, 1));
  return row
    ? {
        accepting: row.accepting,
        updatedAt: row.updatedAt,
        updatedByName: row.updatedByName,
      }
    : { accepting: true, updatedAt: null, updatedByName: null };
}

/**
 * サイト全体の受け付けを止める・再開する。状態が変わったときだけ true を返す
 * （同時に2人が押しても、記録は1回になるように、条件つきで書く）。
 */
export async function setInterviewIntakeAccepting(
  db: Database,
  accepting: boolean,
  actorName: string
): Promise<boolean> {
  const changed = await db
    .insert(interviewSettings)
    .values({ id: 1, accepting, updatedByName: actorName })
    .onConflictDoUpdate({
      target: interviewSettings.id,
      set: { accepting, updatedAt: NOW, updatedByName: actorName },
      setWhere: sql`${interviewSettings.accepting} <> ${accepting ? 1 : 0}`,
    })
    .returning({ id: interviewSettings.id });
  return changed.length > 0;
}

// --- 公開ページ用 ---

export type PublicInterview = {
  id: number;
  goal: string;
  pillars: string[];
};

/**
 * 公開ページ用。この議案の、開いているインタビューの値（聞きたいことと質問の柱）を返す。
 * 閉じている・まだ設定していないときは null。回答は返さない。
 * 議案が公開されているかは、呼ぶ側が公開ページ用の読み出しで確かめる。
 */
export async function findOpenInterviewForPublic(
  db: Database,
  billId: number
): Promise<PublicInterview | null> {
  const [row] = await db
    .select({
      id: billInterviews.id,
      goal: billInterviews.goal,
      pillars: billInterviews.pillars,
    })
    .from(billInterviews)
    .where(
      and(eq(billInterviews.billId, billId), eq(billInterviews.status, "open"))
    );
  return row ?? null;
}

/**
 * 公開ページ用。議案のページに、インタビューの入口を出すか。
 * 議案が公開されていて、公開している解説があり、インタビューを開いていて、サイト全体で
 * 受け付けているときだけ true。1回の問い合わせで確かめる。
 */
export async function isInterviewOpenForBill(
  db: Database,
  key: {
    sessionKind: (typeof assemblySessions.$inferSelect)["kind"];
    year: number;
    month: number;
    numberSeries: (typeof bills.$inferSelect)["numberSeries"];
    number: number;
  }
): Promise<boolean> {
  const [row] = await db
    .select({ id: billInterviews.id })
    .from(billInterviews)
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(
      and(
        eq(billInterviews.status, "open"),
        isPublishedBill,
        hasPublishedExplanation,
        eq(assemblySessions.kind, key.sessionKind),
        eq(assemblySessions.year, key.year),
        eq(assemblySessions.month, key.month),
        eq(bills.numberSeries, key.numberSeries),
        eq(bills.number, key.number),
        sql`coalesce((select ${interviewSettings.accepting} from ${interviewSettings} where ${interviewSettings.id} = 1), 1) = 1`
      )
    )
    .limit(1);
  return row !== undefined;
}

// --- 管理画面用 ---

export type InterviewForAdmin = {
  interview: BillInterview;
  bill: {
    id: number;
    numberSeries: (typeof bills.$inferSelect)["numberSeries"];
    number: number;
    title: string;
    publishStatus: (typeof bills.$inferSelect)["publishStatus"];
    hasPublishedExplanation: boolean;
  };
  session: {
    id: number;
    kind: (typeof assemblySessions.$inferSelect)["kind"];
    year: number;
    month: number;
  };
};

const adminColumns = {
  interview: billInterviews,
  bill: {
    id: bills.id,
    numberSeries: bills.numberSeries,
    number: bills.number,
    title: bills.title,
    publishStatus: bills.publishStatus,
    hasPublishedExplanation: sql<number>`${hasPublishedExplanation}`,
  },
  session: {
    id: assemblySessions.id,
    kind: assemblySessions.kind,
    year: assemblySessions.year,
    month: assemblySessions.month,
  },
};

function toInterviewForAdmin(row: {
  interview: BillInterview;
  bill: Omit<InterviewForAdmin["bill"], "hasPublishedExplanation"> & {
    hasPublishedExplanation: number;
  };
  session: InterviewForAdmin["session"];
}): InterviewForAdmin {
  return {
    ...row,
    bill: {
      ...row.bill,
      hasPublishedExplanation: Number(row.bill.hasPublishedExplanation) === 1,
    },
  };
}

/** 管理画面用。インタビューと、その議案・会期。なければ null。 */
export async function findInterviewForAdmin(
  db: Database,
  interviewId: number
): Promise<InterviewForAdmin | null> {
  const [row] = await db
    .select(adminColumns)
    .from(billInterviews)
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(eq(billInterviews.id, interviewId));
  return row ? toInterviewForAdmin(row) : null;
}

export type InterviewListItem = InterviewForAdmin & {
  responses: {
    total: number;
    pending: number;
    included: number;
    excluded: number;
    lastSubmittedAt: string | null;
  };
};

/** 管理画面用。インタビューの一覧（開いているものを先に、新しい会期の順）。 */
export async function findInterviewsForAdmin(
  db: Database
): Promise<InterviewListItem[]> {
  const counts = db
    .select({
      interviewId: interviewResponses.interviewId,
      total: sql<number>`count(*)`.as("total"),
      pending:
        sql<number>`sum(case when ${interviewResponses.reviewStatus} = 'pending' then 1 else 0 end)`.as(
          "pending"
        ),
      included:
        sql<number>`sum(case when ${interviewResponses.reviewStatus} = 'included' then 1 else 0 end)`.as(
          "included"
        ),
      excluded:
        sql<number>`sum(case when ${interviewResponses.reviewStatus} = 'excluded' then 1 else 0 end)`.as(
          "excluded"
        ),
      lastSubmittedAt: sql<
        string | null
      >`max(${interviewResponses.submittedAt})`.as("last_submitted_at"),
    })
    .from(interviewResponses)
    .groupBy(interviewResponses.interviewId)
    .as("counts");
  const rows = await db
    .select({
      ...adminColumns,
      total: counts.total,
      pending: counts.pending,
      included: counts.included,
      excluded: counts.excluded,
      lastSubmittedAt: counts.lastSubmittedAt,
    })
    .from(billInterviews)
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .leftJoin(counts, eq(counts.interviewId, billInterviews.id))
    .orderBy(
      sql`case ${billInterviews.status} when 'open' then 0 else 1 end`,
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      seriesOrder,
      bills.number
    );
  return rows.map((row) => ({
    ...toInterviewForAdmin(row),
    responses: {
      total: Number(row.total ?? 0),
      pending: Number(row.pending ?? 0),
      included: Number(row.included ?? 0),
      excluded: Number(row.excluded ?? 0),
      lastSubmittedAt: row.lastSubmittedAt ?? null,
    },
  }));
}

export type InterviewCandidateBill = {
  id: number;
  numberSeries: (typeof bills.$inferSelect)["numberSeries"];
  number: number;
  title: string;
  session: InterviewForAdmin["session"];
};

/**
 * 管理画面用。インタビューを設定できる議案（公開していて、公開している解説があり、
 * まだインタビューを設定していないもの）。新しい会期の順。
 */
export async function findInterviewCandidateBills(
  db: Database,
  limit = 200
): Promise<InterviewCandidateBill[]> {
  return db
    .select({
      id: bills.id,
      numberSeries: bills.numberSeries,
      number: bills.number,
      title: bills.title,
      session: adminColumns.session,
    })
    .from(bills)
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(
      and(
        isPublishedBill,
        hasPublishedExplanation,
        sql`not exists (select 1 from ${billInterviews} where ${billInterviews.billId} = ${bills.id})`
      )
    )
    .orderBy(
      desc(assemblySessions.year),
      desc(assemblySessions.month),
      seriesOrder,
      bills.number
    )
    .limit(limit);
}

/**
 * インタビューを設定する（閉じた状態で作る）。公開していて、公開している解説がある
 * 議案だけ。すでにあれば、そのインタビューの ID を返す。設定できない議案なら null。
 */
export async function createInterview(
  db: Database,
  billId: number
): Promise<number | null> {
  const [existing] = await db
    .select({ id: billInterviews.id })
    .from(billInterviews)
    .where(eq(billInterviews.billId, billId));
  if (existing) {
    return existing.id;
  }
  const [eligible] = await db
    .select({ id: bills.id })
    .from(bills)
    .where(and(eq(bills.id, billId), isPublishedBill, hasPublishedExplanation));
  if (!eligible) {
    return null;
  }
  const [row] = await db
    .insert(billInterviews)
    .values({ billId })
    .onConflictDoNothing()
    .returning({ id: billInterviews.id });
  if (row) {
    return row.id;
  }
  // 同時に作られたとき。
  const [created] = await db
    .select({ id: billInterviews.id })
    .from(billInterviews)
    .where(eq(billInterviews.billId, billId));
  return created?.id ?? null;
}

/**
 * 聞きたいことと質問の柱を保存する。開いているインタビューは、開く条件（聞きたいことがあり、
 * 柱が3〜5個）を満たすときだけ保存する（SQL の条件でも確かめる）。保存したら true。
 */
export async function saveInterviewSettings(
  db: Database,
  interviewId: number,
  settings: { goal: string; pillars: string[] },
  actorName: string
): Promise<boolean> {
  const satisfiesOpen =
    settings.goal.trim() !== "" &&
    settings.pillars.length >= MIN_INTERVIEW_PILLARS &&
    settings.pillars.length <= MAX_INTERVIEW_PILLARS;
  const updated = await db
    .update(billInterviews)
    .set({
      goal: settings.goal,
      pillars: settings.pillars,
      updatedAt: NOW,
      updatedByName: actorName,
    })
    .where(
      and(
        eq(billInterviews.id, interviewId),
        satisfiesOpen ? undefined : eq(billInterviews.status, "closed")
      )
    )
    .returning({ id: billInterviews.id });
  return updated.length > 0;
}

/**
 * インタビューを開く・閉じる。状態が変わったときだけ true を返す。
 * 開くのは、議案を公開していて、公開している解説があり、聞きたいことと柱（3〜5個）が
 * そろっているときだけ（SQL の条件でも確かめる）。
 */
export async function setInterviewStatus(
  db: Database,
  interviewId: number,
  status: InterviewStatus,
  actorName: string,
  now: Date
): Promise<boolean> {
  const at = toDbTimestamp(now);
  const opening = status === "open";
  const updated = await db
    .update(billInterviews)
    .set({
      status,
      ...(opening ? { openedAt: at } : { closedAt: at }),
      updatedAt: at,
      updatedByName: actorName,
    })
    .where(
      and(
        eq(billInterviews.id, interviewId),
        sql`${billInterviews.status} <> ${status}`,
        opening
          ? sql`length(trim(${billInterviews.goal})) > 0
              and json_array_length(${billInterviews.pillars}) between ${MIN_INTERVIEW_PILLARS} and ${MAX_INTERVIEW_PILLARS}
              and exists (
                select 1 from ${bills}
                where ${bills.id} = ${billInterviews.billId}
                  and ${bills.publishStatus} = 'published'
                  and exists (
                    select 1 from ${billExplanations}
                    where ${billExplanations.billId} = ${bills.id}
                      and ${billExplanations.publishStatus} = 'published'
                  )
              )`
          : undefined
      )
    )
    .returning({ id: billInterviews.id });
  return updated.length > 0;
}

/** 開いているインタビューの議案のパスの値（受け付けを止める・再開するときにキャッシュを消す）。 */
export async function findOpenInterviewPathSources(
  db: Database
): Promise<BillPathSource[]> {
  return db
    .select({
      bill: {
        id: bills.id,
        numberSeries: bills.numberSeries,
        number: bills.number,
      },
      session: adminColumns.session,
    })
    .from(billInterviews)
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(eq(billInterviews.status, "open"));
}
