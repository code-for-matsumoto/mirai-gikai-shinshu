import { sql } from "void/db";
import { check, index, integer, sqliteTable, text } from "void/schema-d1";
import { bills } from "./bills.ts";
import { isIsoDateOrNull } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 訂正の記録（訂正の履歴のページ /corrections と、議案のページに出す）。
 * 一度足した記録は、消したり書き換えたりしない（訂正の方針）。
 * 議案に関わる訂正は bill_id を入れる（議案のページに出すため）。
 * 議案が消えても記録は残す。
 */
export const corrections = sqliteTable(
  "corrections",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 直した日（`YYYY-MM-DD`）。
    correctedOn: text("corrected_on").notNull(),
    billId: integer("bill_id").references(() => bills.id, {
      onDelete: "set null",
    }),
    // 直したページのパスと名前。
    pagePath: text("page_path").notNull(),
    pageTitle: text("page_title").notNull(),
    // どこを、どう直したか。
    summary: text("summary").notNull(),
    // なぜ直したか。
    reason: text("reason").notNull(),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    index("corrections_bill_id_idx").on(table.billId),
    check(
      "corrections_corrected_on_check",
      sql`${table.correctedOn} is not null and (${isIsoDateOrNull(table.correctedOn)})`
    ),
    check(
      "corrections_page_path_check",
      sql`substr(${table.pagePath}, 1, 1) = '/'`
    ),
    check(
      "corrections_text_check",
      sql`length(trim(${table.pageTitle})) > 0 and length(trim(${table.summary})) > 0 and length(trim(${table.reason})) > 0`
    ),
  ]
);
