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
  BUDGET_LINE_SECTIONS,
  BUDGET_PROJECT_KINDS,
  BUDGET_PUBLISH_STATUSES,
  BUDGET_STAGES,
  BUDGET_TEXT_LIMITS,
  MAX_AMOUNT_THOUSAND_YEN,
  MAX_FISCAL_YEAR,
  MIN_FISCAL_YEAR,
} from "#src/features/budgets/shared/types/budget-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { bills } from "./bills.ts";
import { isIsoDateOrNull, isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;
const MAX_AMOUNT = sql.raw(String(MAX_AMOUNT_THOUSAND_YEN));

function maxLength(limit: number) {
  return sql.raw(String(limit));
}

/**
 * 県の当初予算（一般会計）を、年度ごとに1行（#37）。
 * 数字は、管理者が県の財政課の資料（「当初予算案の概要」など）を見て管理画面で入れる。
 * 資料を自動で読む仕組みは作らない。手順は docs/shinshu/budget-procedure.md。
 *
 * - 金額は千円の単位の整数（列の名前の末尾が `_thousand_yen`）。県の資料の表と同じ単位
 * - 年度（西暦）が公開ページの URL（`/budgets/2026`）になる。公開したあとは変えない
 * - 下書きで入り、公開の前に確かめる項目にチェックして公開する。公開ページ用の読み出しは、
 *   公開しているものだけを返す
 * - 総額・時点は、下書きの間は空でよい（公開するときに確かめる）
 */
export const budgets = sqliteTable(
  "budgets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fiscalYear: integer("fiscal_year").notNull(),
    stage: text("stage", { enum: BUDGET_STAGES }).notNull().default("proposed"),
    // いつの時点の数字か（案なら発表・提出の日、議決後なら議決の日）。
    asOfDate: text("as_of_date"),
    // 一般会計の総額と、前の年度の当初予算の総額。
    totalThousandYen: integer("total_thousand_yen"),
    previousTotalThousandYen: integer("previous_total_thousand_yen"),
    // 公開ページに出す補足（管理者が自分のことばで書く。県の文を写さない）。
    note: text("note"),
    // 当初予算案を審議する会期（ふつうは2月定例会）。会期を消すと空になる。
    sessionId: integer("session_id").references(() => assemblySessions.id, {
      onDelete: "set null",
    }),
    publishStatus: text("publish_status", { enum: BUDGET_PUBLISH_STATUSES })
      .notNull()
      .default("draft"),
    // 最後に公開した時刻。非公開に戻すと空になる。
    publishedAt: text("published_at"),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("budgets_fiscal_year_unique").on(table.fiscalYear),
    check(
      "budgets_fiscal_year_check",
      sql`${table.fiscalYear} between ${sql.raw(String(MIN_FISCAL_YEAR))} and ${sql.raw(String(MAX_FISCAL_YEAR))}`
    ),
    check("budgets_stage_check", isOneOf(table.stage, BUDGET_STAGES)),
    check("budgets_as_of_date_check", isIsoDateOrNull(table.asOfDate)),
    check(
      "budgets_total_check",
      sql`${table.totalThousandYen} is null or ${table.totalThousandYen} between 0 and ${MAX_AMOUNT}`
    ),
    check(
      "budgets_previous_total_check",
      sql`${table.previousTotalThousandYen} is null or ${table.previousTotalThousandYen} between 0 and ${MAX_AMOUNT}`
    ),
    check(
      "budgets_note_check",
      sql`${table.note} is null or (length(trim(${table.note})) > 0 and length(${table.note}) <= ${maxLength(BUDGET_TEXT_LIMITS.note)})`
    ),
    check(
      "budgets_publish_status_check",
      isOneOf(table.publishStatus, BUDGET_PUBLISH_STATUSES)
    ),
    // 公開しているものには、総額・時点・公開した時刻がある。
    check(
      "budgets_published_check",
      sql`${table.publishStatus} = 'draft' or (${table.totalThousandYen} is not null and ${table.asOfDate} is not null and ${table.publishedAt} is not null)`
    ),
    check(
      "budgets_published_at_check",
      sql`${table.publishStatus} = 'published' or ${table.publishedAt} is null`
    ),
  ]
);

/**
 * 金額の行（一般会計の歳出の款・歳入の項目）。並びは管理者が入れた順（position）。
 * 公開ページでは、金額の多い順に並べ直す。
 */
export const budgetLines = sqliteTable(
  "budget_lines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    budgetId: integer("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    section: text("section", { enum: BUDGET_LINE_SECTIONS }).notNull(),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    amountThousandYen: integer("amount_thousand_yen").notNull(),
    // 前の年度の当初予算の金額。前の年度になかった項目は空。
    previousAmountThousandYen: integer("previous_amount_thousand_yen"),
  },
  (table) => [
    uniqueIndex("budget_lines_position_unique").on(
      table.budgetId,
      table.section,
      table.position
    ),
    uniqueIndex("budget_lines_name_unique").on(
      table.budgetId,
      table.section,
      table.name
    ),
    check(
      "budget_lines_section_check",
      isOneOf(table.section, BUDGET_LINE_SECTIONS)
    ),
    check("budget_lines_position_check", sql`${table.position} >= 0`),
    check(
      "budget_lines_name_check",
      sql`length(trim(${table.name})) > 0 and length(${table.name}) <= ${maxLength(BUDGET_TEXT_LIMITS.lineName)}`
    ),
    check(
      "budget_lines_amount_check",
      sql`${table.amountThousandYen} between 0 and ${MAX_AMOUNT}`
    ),
    check(
      "budget_lines_previous_amount_check",
      sql`${table.previousAmountThousandYen} is null or ${table.previousAmountThousandYen} between 0 and ${MAX_AMOUNT}`
    ),
  ]
);

/**
 * 主な事業。名前・区分（新規・拡充・継続）・金額（資料にあれば）と、ひとことの説明。
 * 説明は管理者が自分のことばで短く書く（県の資料の文を写さない）。
 */
export const budgetProjects = sqliteTable(
  "budget_projects",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    budgetId: integer("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: BUDGET_PROJECT_KINDS }).notNull(),
    amountThousandYen: integer("amount_thousand_yen"),
    description: text("description").notNull(),
  },
  (table) => [
    uniqueIndex("budget_projects_position_unique").on(
      table.budgetId,
      table.position
    ),
    check(
      "budget_projects_kind_check",
      isOneOf(table.kind, BUDGET_PROJECT_KINDS)
    ),
    check("budget_projects_position_check", sql`${table.position} >= 0`),
    check(
      "budget_projects_name_check",
      sql`length(trim(${table.name})) > 0 and length(${table.name}) <= ${maxLength(BUDGET_TEXT_LIMITS.projectName)}`
    ),
    check(
      "budget_projects_amount_check",
      sql`${table.amountThousandYen} is null or ${table.amountThousandYen} between 0 and ${MAX_AMOUNT}`
    ),
    check(
      "budget_projects_description_check",
      sql`length(trim(${table.description})) > 0 and length(${table.description}) <= ${maxLength(BUDGET_TEXT_LIMITS.projectDescription)}`
    ),
  ]
);

/** 出典（資料の名前・URL・確かめた日）。数字はどれも、ここに挙げた資料から起こす。 */
export const budgetSources = sqliteTable(
  "budget_sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    budgetId: integer("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    checkedOn: text("checked_on").notNull(),
  },
  (table) => [
    uniqueIndex("budget_sources_position_unique").on(
      table.budgetId,
      table.position
    ),
    check("budget_sources_position_check", sql`${table.position} >= 0`),
    check(
      "budget_sources_title_check",
      sql`length(trim(${table.title})) > 0 and length(${table.title}) <= ${maxLength(BUDGET_TEXT_LIMITS.sourceTitle)}`
    ),
    check(
      "budget_sources_url_check",
      sql`${table.url} like 'https://%' and length(${table.url}) <= 2000`
    ),
    check("budget_sources_checked_on_check", isIsoDateOrNull(table.checkedOn)),
  ]
);

/**
 * 予算に関係する議案（当初予算案・特別会計の予算案・補正予算案など）。
 * 公開ページには、公開している議案だけを出す。議案か予算を消すと、組も消える。
 */
export const budgetBills = sqliteTable(
  "budget_bills",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    budgetId: integer("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("budget_bills_unique").on(table.budgetId, table.billId),
    index("budget_bills_bill_id_idx").on(table.billId),
  ]
);
