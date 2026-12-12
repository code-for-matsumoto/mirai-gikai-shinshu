import {
  assemblySessions,
  billInterviews,
  bills,
  interviewReports,
} from "@schema";
import { and, eq, sql } from "void/db";
import type { Database } from "#src/lib/database.ts";
import {
  INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES,
  type InterviewReportContent,
  type InterviewReportStats,
} from "../../shared/types/interview-report-values.ts";

/*
 * AI インタビューの集計レポート（interview_reports）の読み書き。
 * 公開ページ用の読み出し（findPublished…・hasPublished…）は、公開している議案の、公開した
 * レポートの公開した版だけを返す。1人ずつの回答（interview_responses）は読まない。
 * 管理画面用（…ForAdmin）は、書きかけの版も返す。
 * AI が作った版を書くのは、実行の記録と一緒に書く interview-report-run-repository.ts。
 */

export type InterviewReport = typeof interviewReports.$inferSelect;

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const isPublished = eq(interviewReports.publishStatus, "published");
// 材料にした回答が、公開できる最低の数に足りているか（書きかけの版・公開した版）。
const MIN_RESPONSES = sql.raw(String(INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES));
const draftHasEnoughResponses = sql`json_extract(${interviewReports.stats}, '$.responseCount') >= ${MIN_RESPONSES}`;
const publishedHasEnoughResponses = sql`json_extract(${interviewReports.publishedStats}, '$.responseCount') >= ${MIN_RESPONSES}`;

/** 管理画面用。インタビューのレポート（書きかけの版も）。まだ作っていなければ null。 */
export async function findInterviewReportForAdmin(
  db: Database,
  interviewId: number
): Promise<InterviewReport | null> {
  const [row] = await db
    .select()
    .from(interviewReports)
    .where(eq(interviewReports.interviewId, interviewId));
  return row ?? null;
}

/**
 * 管理者が直した書きかけの版を保存する（版数を1増やす）。公開ページは変わらない。
 * 直し始めたときの版数（checkedRevision）といまの版数が違えば（そのあいだに AI が作り直した・
 * ほかの人が保存した）、保存せずに false を返す。材料と件数は変えない（AI に作らせたときのまま）。
 */
export async function saveInterviewReportDraft(
  db: Database,
  input: {
    interviewId: number;
    checkedRevision: number;
    content: InterviewReportContent;
    editorName: string;
  }
): Promise<boolean> {
  const updated = await db
    .update(interviewReports)
    .set({
      content: input.content,
      editedByName: input.editorName,
      revision: sql`${interviewReports.revision} + 1`,
      updatedAt: NOW,
    })
    .where(
      and(
        eq(interviewReports.interviewId, input.interviewId),
        eq(interviewReports.revision, input.checkedRevision)
      )
    )
    .returning({ id: interviewReports.id });
  return updated.length > 0;
}

export type PublishInterviewReportOutcome =
  | { kind: "published" | "updated" }
  | { kind: "stale" | "not_found" | "too_few_responses" };

/**
 * 書きかけの版を公開する（公開中なら、公開した版を置き換える）。
 * 確かめた版数と、いまの版数が違えば公開しない（stale。SQL の条件でも確かめる）。
 * 材料にした回答が INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES 件より少なければ公開しない
 * （too_few_responses。SQL の条件と、DB の CHECK 制約でも確かめる）。
 * 写しの疑いがないかは、呼ぶ側が確かめてから呼ぶ。
 */
export async function publishInterviewReport(
  db: Database,
  input: { interviewId: number; checkedRevision: number }
): Promise<PublishInterviewReportOutcome> {
  const current = await findInterviewReportForAdmin(db, input.interviewId);
  if (!current) {
    return { kind: "not_found" };
  }
  if (current.revision !== input.checkedRevision) {
    return { kind: "stale" };
  }
  if (current.stats.responseCount < INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES) {
    return { kind: "too_few_responses" };
  }
  const action =
    current.publishStatus === "published" ? "updated" : "published";
  const updated = await db
    .update(interviewReports)
    .set({
      publishStatus: "published",
      publishedContent: sql`${interviewReports.content}`,
      publishedStats: sql`${interviewReports.stats}`,
      publishedAt: NOW,
      firstPublishedAt: sql`coalesce(${interviewReports.firstPublishedAt}, ${NOW})`,
    })
    .where(
      and(
        eq(interviewReports.interviewId, input.interviewId),
        eq(interviewReports.revision, input.checkedRevision),
        draftHasEnoughResponses
      )
    )
    .returning({ id: interviewReports.id });
  return updated.length === 0 ? { kind: "stale" } : { kind: action };
}

/**
 * 非公開（下書き）に戻す。公開した版を消す（書きかけの版は残る）。公開していなければ
 * 何もせず false。
 */
export async function unpublishInterviewReport(
  db: Database,
  interviewId: number
): Promise<boolean> {
  const updated = await db
    .update(interviewReports)
    .set({
      publishStatus: "draft",
      publishedContent: null,
      publishedStats: null,
      publishedAt: null,
      firstPublishedAt: null,
    })
    .where(and(eq(interviewReports.interviewId, interviewId), isPublished))
    .returning({ id: interviewReports.id });
  return updated.length > 0;
}

// --- 公開ページ用 ---

/** 議案を、県議会の区切り（会期の種別・年・月、番号の区分・連番）で見分ける鍵。 */
export type PublicBillKey = {
  sessionKind: (typeof assemblySessions.$inferSelect)["kind"];
  year: number;
  month: number;
  numberSeries: (typeof bills.$inferSelect)["numberSeries"];
  number: number;
};

function byBillKey(key: PublicBillKey) {
  return and(
    eq(assemblySessions.kind, key.sessionKind),
    eq(assemblySessions.year, key.year),
    eq(assemblySessions.month, key.month),
    eq(bills.numberSeries, key.numberSeries),
    eq(bills.number, key.number)
  );
}

/** 公開ページに出す、公開したレポート（公開した版だけ。回答は含まない）。 */
export type PublishedInterviewReport = {
  content: InterviewReportContent;
  stats: InterviewReportStats;
  publishedAt: string;
  firstPublishedAt: string;
  bill: {
    id: number;
    numberSeries: (typeof bills.$inferSelect)["numberSeries"];
    number: number;
    title: string;
  };
  session: {
    kind: (typeof assemblySessions.$inferSelect)["kind"];
    year: number;
    month: number;
  };
};

/**
 * 公開ページ用。議案の、公開したレポート。議案が公開されていない・レポートを公開して
 * いない・材料にした回答が公開できる数に足りなければ null（CHECK 制約と二重に守る）。返すのは公開した版と件数だけで、書きかけの版と回答は返さない。
 */
export async function findPublishedInterviewReport(
  db: Database,
  key: PublicBillKey
): Promise<PublishedInterviewReport | null> {
  const [row] = await db
    .select({
      content: interviewReports.publishedContent,
      stats: interviewReports.publishedStats,
      publishedAt: interviewReports.publishedAt,
      firstPublishedAt: interviewReports.firstPublishedAt,
      bill: {
        id: bills.id,
        numberSeries: bills.numberSeries,
        number: bills.number,
        title: bills.title,
      },
      session: {
        kind: assemblySessions.kind,
        year: assemblySessions.year,
        month: assemblySessions.month,
      },
    })
    .from(interviewReports)
    .innerJoin(
      billInterviews,
      eq(billInterviews.id, interviewReports.interviewId)
    )
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(
      and(
        isPublished,
        publishedHasEnoughResponses,
        eq(bills.publishStatus, "published"),
        byBillKey(key)
      )
    )
    .limit(1);
  if (
    !row ||
    row.content === null ||
    row.stats === null ||
    row.publishedAt === null ||
    row.firstPublishedAt === null
  ) {
    return null;
  }
  return {
    content: row.content,
    stats: row.stats,
    publishedAt: row.publishedAt,
    firstPublishedAt: row.firstPublishedAt,
    bill: row.bill,
    session: row.session,
  };
}

/**
 * 公開ページ用。議案に、公開したレポートがあるか（議案のページとインタビューのページから
 * リンクするため）。議案が公開されていない・材料にした回答が公開できる数に足りなければ false。
 */
export async function hasPublishedInterviewReport(
  db: Database,
  key: PublicBillKey
): Promise<boolean> {
  const [row] = await db
    .select({ id: interviewReports.id })
    .from(interviewReports)
    .innerJoin(
      billInterviews,
      eq(billInterviews.id, interviewReports.interviewId)
    )
    .innerJoin(bills, eq(bills.id, billInterviews.billId))
    .innerJoin(assemblySessions, eq(assemblySessions.id, bills.sessionId))
    .where(
      and(
        isPublished,
        publishedHasEnoughResponses,
        eq(bills.publishStatus, "published"),
        byBillKey(key)
      )
    )
    .limit(1);
  return row !== undefined;
}
