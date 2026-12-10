import { sql } from "void/db";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "void/schema-d1";
import {
  THEME_DESCRIPTION_MAX_LENGTH,
  THEME_NAME_MAX_LENGTH,
  THEME_SLUG_MAX_LENGTH,
  THEME_SORT_ORDER_MAX,
} from "#src/features/themes/shared/types/theme-values.ts";
import { bills } from "./bills.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * テーマ（子育て・医療・福祉・教育など）。議案番号を知らない人が、関心のあることから
 * 議案を探せるようにするための分類。運営者が管理画面で作り、議案に付ける。
 *
 * slug は公開ページの URL（`/themes/<slug>`）になるので、作ったあとは変えない。
 * 名前・説明・並び順は変えてよい。
 * 最初のテーマは、マイグレーション（db/migrations/）の INSERT で入れてある。
 *
 * 議案への付与は bill_themes に持つ。請願・陳情や発言通告にも付けるときは、
 * 同じ形の表（petition_themes など）を足し、themes はそのまま共有する。
 */
export const themes = sqliteTable(
  "themes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("themes_slug_unique").on(table.slug),
    uniqueIndex("themes_name_unique").on(table.name),
    // 英小文字・数字と、間のハイフンだけ（`health-welfare`）。
    check(
      "themes_slug_check",
      sql`length(${table.slug}) between 1 and ${sql.raw(String(THEME_SLUG_MAX_LENGTH))} and ${table.slug} not glob '*[^a-z0-9-]*' and ${table.slug} not glob '-*' and ${table.slug} not glob '*-' and ${table.slug} not glob '*--*'`
    ),
    check(
      "themes_name_check",
      sql`length(trim(${table.name})) > 0 and length(${table.name}) <= ${sql.raw(String(THEME_NAME_MAX_LENGTH))}`
    ),
    check(
      "themes_description_check",
      sql`length(${table.description}) <= ${sql.raw(String(THEME_DESCRIPTION_MAX_LENGTH))}`
    ),
    check(
      "themes_sort_order_check",
      sql`${table.sortOrder} between 0 and ${sql.raw(String(THEME_SORT_ORDER_MAX))}`
    ),
  ]
);

/**
 * 議案に付けたテーマ。1つの議案に、同じテーマは1回だけ。
 * 議案かテーマを消すと、付与も消える。
 */
export const billThemes = sqliteTable(
  "bill_themes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    themeId: integer("theme_id")
      .notNull()
      .references(() => themes.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("bill_themes_bill_theme_unique").on(
      table.billId,
      table.themeId
    ),
    index("bill_themes_theme_id_idx").on(table.themeId),
  ]
);
