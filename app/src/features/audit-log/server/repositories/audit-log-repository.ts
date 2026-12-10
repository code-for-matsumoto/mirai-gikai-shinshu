import { auditLogs } from "@schema";
import { count, desc, eq } from "void/db";
import type { Database } from "#src/lib/database.ts";
import type { AuditLogEntry } from "../../shared/types/audit-log-entry.ts";
import type { AuditLogTargetType } from "../../shared/types/audit-log-values.ts";

export type {
  AuditLogActor,
  AuditLogEntry,
  AuditLogTarget,
} from "../../shared/types/audit-log-entry.ts";

export type AuditLog = typeof auditLogs.$inferSelect;

// D1 は1つの文に置けるパラメータが100まで。1行に6つ使う。
const ROWS_PER_STATEMENT = 15;

function toRow(entry: AuditLogEntry): typeof auditLogs.$inferInsert {
  return {
    actorUserId: entry.actor.id,
    actorName: entry.actor.name,
    action: entry.action,
    targetType: entry.target.type,
    targetId: String(entry.target.id),
    targetLabel: entry.target.label,
  };
}

/**
 * 操作を1件記録する。操作が済んだあとに呼ぶ。
 *
 *   await recordAuditLog(db, {
 *     actor: admin,
 *     action: "bill_published",
 *     target: { type: "bill", id: bill.id, label: "知事提出 第1号 …" },
 *   });
 */
export async function recordAuditLog(
  db: Database,
  entry: AuditLogEntry
): Promise<void> {
  await db.insert(auditLogs).values(toRow(entry));
}

/** 操作をまとめて記録する（議案をまとめて公開したときなど）。 */
export async function recordAuditLogs(
  db: Database,
  entries: AuditLogEntry[]
): Promise<void> {
  for (let start = 0; start < entries.length; start += ROWS_PER_STATEMENT) {
    await db
      .insert(auditLogs)
      .values(entries.slice(start, start + ROWS_PER_STATEMENT).map(toRow));
  }
}

/**
 * 記録を書く文を返す。ほかの書き込みと同じ db.batch に入れて、
 * 操作と記録を一緒に書く（どちらかだけが残らないようにする）ときに使う。
 */
export function buildAuditLogInsert(db: Database, entry: AuditLogEntry) {
  return db.insert(auditLogs).values(toRow(entry));
}

/** 記録を新しい順に返す。 */
export async function findAuditLogs(
  db: Database,
  options: {
    limit: number;
    offset?: number;
    targetType?: AuditLogTargetType;
  }
): Promise<AuditLog[]> {
  return db
    .select()
    .from(auditLogs)
    .where(
      options.targetType === undefined
        ? undefined
        : eq(auditLogs.targetType, options.targetType)
    )
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(options.limit)
    .offset(options.offset ?? 0);
}

/** 記録の件数。 */
export async function countAuditLogs(
  db: Database,
  options: { targetType?: AuditLogTargetType } = {}
): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(auditLogs)
    .where(
      options.targetType === undefined
        ? undefined
        : eq(auditLogs.targetType, options.targetType)
    );
  return row?.count ?? 0;
}
