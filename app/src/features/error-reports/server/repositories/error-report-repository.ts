import { errorReports } from "@schema";
import { and, count, desc, eq, gt, sql } from "void/db";
import { toDbTimestamp } from "#src/features/assembly-site/shared/utils/import-run-state.ts";
import type { AuditLogActor } from "#src/features/audit-log/shared/types/audit-log-entry.ts";
import type { Database } from "#src/lib/database.ts";
import type { ErrorReportStatus } from "../../shared/types/error-report-values.ts";

/*
 * 読んだ人からの誤りの報告。
 * 送った人について持つのは、本文とページのパスだけ（列を足さない）。
 * 本文は、ログ・エラーの文言・操作の記録に出さない。DB のエラーは、ドライバが
 * 文とパラメータ（本文）を文言に入れることがあるので、呼ぶ側でも文言を出さない。
 */

export type ErrorReport = typeof errorReports.$inferSelect;

/** 報告を1件保存する。保存した報告の id を返す。 */
export async function insertErrorReport(
  db: Database,
  input: { pagePath: string; body: string }
): Promise<number> {
  const [row] = await db
    .insert(errorReports)
    .values({ pagePath: input.pagePath, body: input.body })
    .returning({ id: errorReports.id });
  return row.id;
}

/** この時刻より後に保存した報告の数（サイト全体の上限に使う）。 */
export async function countReportsSince(
  db: Database,
  since: Date
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(errorReports)
    .where(gt(errorReports.createdAt, toDbTimestamp(since)));
  return row?.count ?? 0;
}

/** 同じページへの同じ本文が、この時刻より後に保存されているか。 */
export async function hasSameReportSince(
  db: Database,
  input: { pagePath: string; body: string; since: Date }
): Promise<boolean> {
  const [row] = await db
    .select({ id: errorReports.id })
    .from(errorReports)
    .where(
      and(
        gt(errorReports.createdAt, toDbTimestamp(input.since)),
        eq(errorReports.pagePath, input.pagePath),
        eq(errorReports.body, input.body)
      )
    )
    .limit(1);
  return row !== undefined;
}

/** 管理画面用。報告を新しい順に返す。status を省くとすべて。 */
export async function findErrorReportsForAdmin(
  db: Database,
  options: { status?: ErrorReportStatus; limit: number; offset?: number }
): Promise<ErrorReport[]> {
  return db
    .select()
    .from(errorReports)
    .where(
      options.status === undefined
        ? undefined
        : eq(errorReports.status, options.status)
    )
    .orderBy(desc(errorReports.createdAt), desc(errorReports.id))
    .limit(options.limit)
    .offset(options.offset ?? 0);
}

/** 管理画面用。報告の数。status を省くとすべて。 */
export async function countErrorReports(
  db: Database,
  options: { status?: ErrorReportStatus } = {}
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(errorReports)
    .where(
      options.status === undefined
        ? undefined
        : eq(errorReports.status, options.status)
    );
  return row?.count ?? 0;
}

/** 管理画面用。報告を1件返す。なければ null。 */
export async function findErrorReportById(
  db: Database,
  id: number
): Promise<ErrorReport | null> {
  const [row] = await db
    .select()
    .from(errorReports)
    .where(eq(errorReports.id, id));
  return row ?? null;
}

/**
 * 未対応の報告を対応済みにする。未対応だったときだけ書き、書いたら true。
 * 2人が同時に押しても、記録が二重にならないよう、条件つきの UPDATE で書く。
 */
export async function resolveErrorReport(
  db: Database,
  id: number,
  actor: AuditLogActor,
  now: Date
): Promise<boolean> {
  const rows = await db
    .update(errorReports)
    .set({
      status: "resolved",
      resolvedAt: toDbTimestamp(now),
      resolvedByUserId: actor.id,
      resolvedByName: actor.name,
    })
    .where(and(eq(errorReports.id, id), eq(errorReports.status, "open")))
    .returning({ id: errorReports.id });
  return rows.length > 0;
}

/** 対応済みの報告を未対応に戻す。対応済みだったときだけ書き、書いたら true。 */
export async function reopenErrorReport(
  db: Database,
  id: number
): Promise<boolean> {
  const rows = await db
    .update(errorReports)
    .set({
      status: "open",
      resolvedAt: null,
      resolvedByUserId: null,
      resolvedByName: null,
    })
    .where(and(eq(errorReports.id, id), eq(errorReports.status, "resolved")))
    .returning({ id: errorReports.id });
  return rows.length > 0;
}

/** 管理者のメモを書く（null で消す）。報告があれば true。 */
export async function updateErrorReportNote(
  db: Database,
  id: number,
  note: string | null
): Promise<boolean> {
  const rows = await db
    .update(errorReports)
    .set({ adminNote: note })
    .where(eq(errorReports.id, id))
    .returning({ id: errorReports.id });
  return rows.length > 0;
}

/**
 * 対応済みにしてから決まった日数がたった報告を消す（取り込みの Workflow の最後に呼ぶ）。
 * 未対応の報告は消さない。消した数を返す。
 */
export async function deleteResolvedErrorReports(
  db: Database,
  options: { resolvedBefore: Date; limit: number }
): Promise<number> {
  const deleted = await db
    .delete(errorReports)
    .where(
      sql`${errorReports.id} in (
        select old.id from error_reports as old
        where old.status = 'resolved' and old.resolved_at < ${toDbTimestamp(options.resolvedBefore)}
        order by old.resolved_at
        limit ${options.limit}
      )`
    )
    .returning({ id: errorReports.id });
  return deleted.length;
}
