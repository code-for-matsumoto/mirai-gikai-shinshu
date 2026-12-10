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
  EXPLANATION_LEVELS,
  EXPLANATION_ORIGINS,
  EXPLANATION_PUBLISH_ACTIONS,
  EXPLANATION_PUBLISH_STATUSES,
  type ExplanationSource,
} from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 議案の解説。1つの議案に、詳しさ（ふつう・くわしく）ごとに1つまで。
 *
 * 書きかけの版（headline・summary・body・origin・sources）と、公開した版
 * （published_ の列）を分けて持つ。管理画面で保存すると書きかけの版だけが変わり、
 * 公開の前に確かめる項目にチェックして「公開」したときに、書きかけの版を公開した版に
 * 写す。公開ページには公開した版だけを出す（確かめていない直しが出ないようにするため）。
 * 非公開に戻すと、公開した版を消す。
 * 本文は Markdown。出典は JSON の配列（ExplanationSource[]）。
 */
export const billExplanations = sqliteTable(
  "bill_explanations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    level: text("level", { enum: EXPLANATION_LEVELS }).notNull(),
    // 書きかけの版。
    headline: text("headline").notNull(),
    summary: text("summary").notNull(),
    body: text("body").notNull(),
    origin: text("origin", { enum: EXPLANATION_ORIGINS }).notNull(),
    sources: text("sources", { mode: "json" })
      .$type<ExplanationSource[]>()
      .notNull(),
    publishStatus: text("publish_status", {
      enum: EXPLANATION_PUBLISH_STATUSES,
    })
      .notNull()
      .default("draft"),
    // 公開した版。公開しているときだけ入る。
    publishedHeadline: text("published_headline"),
    publishedSummary: text("published_summary"),
    publishedBody: text("published_body"),
    publishedOrigin: text("published_origin", { enum: EXPLANATION_ORIGINS }),
    publishedSources: text("published_sources", {
      mode: "json",
    }).$type<ExplanationSource[]>(),
    // 公開した版を最後に写した日時（公開ページの「更新日」）。
    publishedAt: text("published_at"),
    // 初めて公開した日時（公開ページの「公開日」）。非公開に戻しても残す。
    firstPublishedAt: text("first_published_at"),
    // 書きかけの版の版数。保存するたびに1増える。公開するときに、確かめた版と
    // 同じかを見る（確かめているあいだにほかの人が保存した版を、公開しないため）。
    revision: integer("revision").notNull().default(1),
    createdAt: text("created_at").notNull().default(NOW),
    // 書きかけの版を最後に保存した日時。
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("bill_explanations_bill_level_unique").on(
      table.billId,
      table.level
    ),
    check(
      "bill_explanations_level_check",
      isOneOf(table.level, EXPLANATION_LEVELS)
    ),
    check(
      "bill_explanations_headline_check",
      sql`length(trim(${table.headline})) > 0`
    ),
    check(
      "bill_explanations_origin_check",
      isOneOf(table.origin, EXPLANATION_ORIGINS)
    ),
    check(
      "bill_explanations_sources_check",
      sql`json_valid(${table.sources}) and json_type(${table.sources}) = 'array'`
    ),
    check(
      "bill_explanations_publish_status_check",
      isOneOf(table.publishStatus, EXPLANATION_PUBLISH_STATUSES)
    ),
    check(
      "bill_explanations_published_origin_check",
      isOneOf(table.publishedOrigin, EXPLANATION_ORIGINS)
    ),
    check(
      "bill_explanations_published_sources_check",
      sql`${table.publishedSources} is null or (json_valid(${table.publishedSources}) and json_type(${table.publishedSources}) = 'array')`
    ),
    // 公開しているときは、公開した版がそろっている。下書きのときは、公開した版がない。
    check(
      "bill_explanations_published_version_check",
      sql`(${table.publishStatus} = 'published') = (${table.publishedHeadline} is not null and ${table.publishedSummary} is not null and ${table.publishedBody} is not null and ${table.publishedOrigin} is not null and ${table.publishedSources} is not null and ${table.publishedAt} is not null and ${table.firstPublishedAt} is not null)`
    ),
    check(
      "bill_explanations_unpublished_version_check",
      sql`${table.publishStatus} = 'published' or (${table.publishedHeadline} is null and ${table.publishedSummary} is null and ${table.publishedBody} is null and ${table.publishedOrigin} is null and ${table.publishedSources} is null and ${table.publishedAt} is null)`
    ),
  ]
);

/**
 * 解説の公開の履歴（いつ、だれが、公開・更新・非公開にしたか）。操作のたびに1行足し、
 * 消さない。公開・更新のときは、そのとき公開した版を写して残す
 * （訂正のときに、前に何を出していたかを確かめられるようにするため）。
 * 管理者は、アカウントが消えても分かるように、名前を写して残す。
 */
export const billExplanationPublishEvents = sqliteTable(
  "bill_explanation_publish_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    explanationId: integer("explanation_id")
      .notNull()
      .references(() => billExplanations.id, { onDelete: "cascade" }),
    action: text("action", { enum: EXPLANATION_PUBLISH_ACTIONS }).notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    occurredAt: text("occurred_at").notNull().default(NOW),
    // 公開・更新のときの版。非公開にしたときは空。
    headline: text("headline"),
    summary: text("summary"),
    body: text("body"),
    origin: text("origin", { enum: EXPLANATION_ORIGINS }),
    sources: text("sources", { mode: "json" }).$type<ExplanationSource[]>(),
  },
  (table) => [
    index("bill_explanation_publish_events_explanation_idx").on(
      table.explanationId
    ),
    check(
      "bill_explanation_publish_events_action_check",
      isOneOf(table.action, EXPLANATION_PUBLISH_ACTIONS)
    ),
    check(
      "bill_explanation_publish_events_origin_check",
      isOneOf(table.origin, EXPLANATION_ORIGINS)
    ),
    check(
      "bill_explanation_publish_events_version_check",
      sql`(${table.action} = 'unpublished') = (${table.headline} is null and ${table.summary} is null and ${table.body} is null and ${table.origin} is null and ${table.sources} is null)`
    ),
  ]
);

/**
 * 議案のプレビュー用のトークン。URL（/preview/bills/<トークン>）を知っている人だけが、
 * 公開の前の議案と解説（書きかけの版）を見られる。1つの議案に1つまで。
 * 作り直すと前の URL は使えなくなり、消すとプレビューできなくなる。
 */
export const billPreviewTokens = sqliteTable(
  "bill_preview_tokens",
  {
    billId: integer("bill_id")
      .primaryKey()
      .references(() => bills.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("bill_preview_tokens_token_unique").on(table.token),
    // 推測できない長さにする（src/features/bill-explanations/shared/utils/preview-token.ts）。
    check("bill_preview_tokens_token_check", sql`length(${table.token}) >= 32`),
  ]
);
