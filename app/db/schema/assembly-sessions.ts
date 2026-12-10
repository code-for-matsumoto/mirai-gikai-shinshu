import { sql } from "void/db";
import { check, integer, sqliteTable, text, uniqueIndex } from "void/schema-d1";
import { ASSEMBLY_SESSION_KINDS } from "#src/features/assembly-sessions/shared/types/assembly-session-values.ts";
import { isIsoDateOrNull, isOneOf } from "./sql-checks.ts";

/**
 * 長野県議会の会期（定例会・臨時会）。
 * テーブル名は Better Auth の `session` と紛れないよう assembly_sessions にする。
 * 年・月は会期の名前（令和8年11月定例会）に使う西暦の年と月。
 * 日付は `YYYY-MM-DD` の文字列で持つ（タイムゾーンで日がずれないため）。
 */
export const assemblySessions = sqliteTable(
  "assembly_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind", { enum: ASSEMBLY_SESSION_KINDS }).notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    // 通算の回次（令和8年9月定例会＝第445回）。会議録が出るまで分からないので空を許す。
    sessionNumber: integer("session_number"),
    openedOn: text("opened_on"),
    closedOn: text("closed_on"),
    // 県議会サイトの、この会期のページ。
    sourceUrl: text("source_url").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`),
  },
  (table) => [
    // 取り込みで同じ会期を重複させないための鍵。
    uniqueIndex("assembly_sessions_kind_year_month_unique").on(
      table.kind,
      table.year,
      table.month
    ),
    uniqueIndex("assembly_sessions_session_number_unique").on(
      table.sessionNumber
    ),
    check(
      "assembly_sessions_kind_check",
      isOneOf(table.kind, ASSEMBLY_SESSION_KINDS)
    ),
    check(
      "assembly_sessions_year_check",
      sql`${table.year} between 1947 and 9999`
    ),
    check(
      "assembly_sessions_month_check",
      sql`${table.month} between 1 and 12`
    ),
    check(
      "assembly_sessions_session_number_check",
      sql`${table.sessionNumber} is null or ${table.sessionNumber} >= 1`
    ),
    check("assembly_sessions_opened_on_check", isIsoDateOrNull(table.openedOn)),
    check("assembly_sessions_closed_on_check", isIsoDateOrNull(table.closedOn)),
    check(
      "assembly_sessions_period_check",
      sql`${table.openedOn} is null or ${table.closedOn} is null or ${table.closedOn} >= ${table.openedOn}`
    ),
  ]
);
