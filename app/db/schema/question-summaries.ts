import { sql } from "void/db";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "void/schema-d1";
import { QUESTION_KINDS } from "#src/features/question-notices/shared/types/question-notice-values.ts";
import {
  type AiQuestionSummaryItem,
  type MinutesSource,
  QUESTION_SUMMARY_ORIGINS,
  QUESTION_SUMMARY_PUBLISH_STATUSES,
  QUESTION_SUMMARY_RUN_STATUSES,
  type QuestionSummaryItem,
} from "#src/features/question-summaries/shared/types/question-summary-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 一般質問・代表質問の要約（#38）。発言通告の1人分（会期・種類・発言者の鍵）に1つ。
 *
 * 発言通告の行（question_notices）は版が変わるたびに作り直されるので、要約は行の id ではなく、
 * 版をまたいで変わらない鍵（会期・種類・speaker_key）で持つ。公開ページでは、いま公開している
 * 発言通告の版の同じ鍵の発言者に付けて出す（通告を公開していなければ、要約も出ない）。
 *
 * 書きかけの版（items・source・origin）と、公開した版（published_ の列）を分けて持つ
 * （議案の解説 bill_explanations と同じ）。会議録の本文と、AI が会議録から抜き出した箇所は持たない。
 * speaker_name は、管理画面で、通告の版から外れた人を見分けるために写しておく。
 */
export const questionSummaries = sqliteTable(
  "question_summaries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => assemblySessions.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: QUESTION_KINDS }).notNull(),
    // 発言通告の発言者の鍵（氏名とふりがなを正規化したもの。question_notices.speaker_key）。
    speakerKey: text("speaker_key").notNull(),
    speakerName: text("speaker_name").notNull(),
    // 書きかけの版。
    items: text("items", { mode: "json" })
      .$type<QuestionSummaryItem[]>()
      .notNull(),
    // 要約のもとにした会議録。まだ入れていなければ空（空のままでは公開できない）。
    source: text("source", { mode: "json" }).$type<MinutesSource>(),
    origin: text("origin", { enum: QUESTION_SUMMARY_ORIGINS }).notNull(),
    publishStatus: text("publish_status", {
      enum: QUESTION_SUMMARY_PUBLISH_STATUSES,
    })
      .notNull()
      .default("draft"),
    // 公開した版。公開しているときだけ入る。
    publishedItems: text("published_items", { mode: "json" }).$type<
      QuestionSummaryItem[]
    >(),
    publishedSource: text("published_source", {
      mode: "json",
    }).$type<MinutesSource>(),
    publishedOrigin: text("published_origin", {
      enum: QUESTION_SUMMARY_ORIGINS,
    }),
    // 公開した版を最後に写した日時。
    publishedAt: text("published_at"),
    // 書きかけの版の版数。保存するたびに1増える。公開するときに、確かめた版と同じかを見る。
    revision: integer("revision").notNull().default(1),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("question_summaries_speaker_unique").on(
      table.sessionId,
      table.kind,
      table.speakerKey
    ),
    index("question_summaries_session_status_idx").on(
      table.sessionId,
      table.publishStatus
    ),
    check("question_summaries_kind_check", isOneOf(table.kind, QUESTION_KINDS)),
    check(
      "question_summaries_speaker_key_check",
      sql`length(trim(${table.speakerKey})) > 0`
    ),
    check(
      "question_summaries_items_check",
      sql`json_valid(${table.items}) and json_type(${table.items}) = 'array'`
    ),
    check(
      "question_summaries_source_check",
      sql`${table.source} is null or (json_valid(${table.source}) and json_type(${table.source}) = 'object')`
    ),
    check(
      "question_summaries_origin_check",
      isOneOf(table.origin, QUESTION_SUMMARY_ORIGINS)
    ),
    check(
      "question_summaries_publish_status_check",
      isOneOf(table.publishStatus, QUESTION_SUMMARY_PUBLISH_STATUSES)
    ),
    check(
      "question_summaries_published_origin_check",
      isOneOf(table.publishedOrigin, QUESTION_SUMMARY_ORIGINS)
    ),
    // 公開しているときは、公開した版がそろっていて、項目が1つ以上ある。
    // 下書きのときは、公開した版がない。
    check(
      "question_summaries_published_version_check",
      sql`(${table.publishStatus} = 'published') = (${table.publishedItems} is not null and ${table.publishedSource} is not null and ${table.publishedOrigin} is not null and ${table.publishedAt} is not null)`
    ),
    check(
      "question_summaries_published_items_check",
      sql`${table.publishedItems} is null or (json_valid(${table.publishedItems}) and json_type(${table.publishedItems}) = 'array' and json_array_length(${table.publishedItems}) > 0)`
    ),
    check(
      "question_summaries_published_source_check",
      sql`${table.publishedSource} is null or (json_valid(${table.publishedSource}) and json_type(${table.publishedSource}) = 'object')`
    ),
  ]
);

/**
 * AI に要約を作らせた実行（Workflow の1回分）の記録。ai_draft_runs（#34）と同じ形。
 * 状態・起動した管理者・モデル・会議録の名前と URL・本文の文字数・使った量・費用の目安・
 * かかった時間を残す。プロンプト・会議録の本文・モデルが返した本文は入れない。
 * 失敗の内容（error_message）には、こちらで決めた文と、エラーの種類だけを入れる。
 */
export const questionSummaryRuns = sqliteTable(
  "question_summary_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    summaryId: integer("summary_id")
      .notNull()
      .references(() => questionSummaries.id, { onDelete: "cascade" }),
    workflowInstanceId: text("workflow_instance_id").notNull(),
    status: text("status", { enum: QUESTION_SUMMARY_RUN_STATUSES })
      .notNull()
      .default("running"),
    modelId: text("model_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    // 渡した会議録の名前・URL・ページ・確かめた日（本文は入れない）。
    source: text("source", { mode: "json" }).$type<MinutesSource>().notNull(),
    // 渡した会議録の本文の文字数（本文そのものは入れない）。
    sourceTextLength: integer("source_text_length").notNull(),
    startedAt: text("started_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    durationMs: integer("duration_ms"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    cacheWriteTokens: integer("cache_write_tokens"),
    reasoningTokens: integer("reasoning_tokens"),
    estimatedCostMicroUsd: integer("estimated_cost_micro_usd"),
    errorMessage: text("error_message"),
  },
  (table) => [
    uniqueIndex("question_summary_runs_instance_unique").on(
      table.workflowInstanceId
    ),
    // 実行中の実行は、1つの要約に1つまで。
    uniqueIndex("question_summary_runs_running_unique")
      .on(table.summaryId)
      .where(sql`${table.status} = 'running'`),
    index("question_summary_runs_summary_started_at_idx").on(
      table.summaryId,
      table.startedAt
    ),
    index("question_summary_runs_started_at_idx").on(table.startedAt),
    check(
      "question_summary_runs_status_check",
      isOneOf(table.status, QUESTION_SUMMARY_RUN_STATUSES)
    ),
    check(
      "question_summary_runs_finished_at_check",
      sql`(${table.status} = 'running') = (${table.finishedAt} is null)`
    ),
    check(
      "question_summary_runs_error_check",
      sql`(${table.status} = 'failed') = (${table.errorMessage} is not null)`
    ),
    check(
      "question_summary_runs_source_check",
      sql`json_valid(${table.source}) and json_type(${table.source}) = 'object'`
    ),
  ]
);

/**
 * 実行の間だけ置く、会議録の本文（管理者が PDF から写して貼った、1人分の質問と答弁）。
 * Workflow が読み、実行が終わったら（できても失敗しても）消す。公開しない。
 */
export const questionSummarySourceTexts = sqliteTable(
  "question_summary_source_texts",
  {
    runId: integer("run_id")
      .primaryKey()
      .references(() => questionSummaryRuns.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: text("created_at").notNull().default(NOW),
  }
);

/**
 * AI が作った要約の下書き（候補）。実行ごとに1つ。要約の書きかけの版とは別に持ち、
 * 管理者が見て「取り込む」と、書きかけの版に写る。公開ページには出ない。
 *
 * items には、会議録から抜き出した短い箇所（excerpts）が入る。管理者が会議録と見比べるための
 * もので、公開しない。長く持たないように、新しい下書きができたら同じ要約の古い下書きを消し、
 * 作ってから AI_QUESTION_SUMMARY_DRAFT_RETENTION_DAYS 日たったものも消す。
 * 取り込むときは、抜き出しを落として要約の項目だけを写す。
 */
export const aiQuestionSummaryDrafts = sqliteTable(
  "ai_question_summary_drafts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => questionSummaryRuns.id, { onDelete: "cascade" }),
    summaryId: integer("summary_id")
      .notNull()
      .references(() => questionSummaries.id, { onDelete: "cascade" }),
    items: text("items", { mode: "json" })
      .$type<AiQuestionSummaryItem[]>()
      .notNull(),
    // 会議録で確かめられなかったこと・会議録の中の食い違いなど（AI からの指摘）。
    gaps: text("gaps", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().default(NOW),
    importedAt: text("imported_at"),
    importedByName: text("imported_by_name"),
  },
  (table) => [
    uniqueIndex("ai_question_summary_drafts_run_unique").on(table.runId),
    index("ai_question_summary_drafts_summary_idx").on(table.summaryId),
    index("ai_question_summary_drafts_created_at_idx").on(table.createdAt),
    check(
      "ai_question_summary_drafts_items_check",
      sql`json_valid(${table.items}) and json_type(${table.items}) = 'array'`
    ),
    check(
      "ai_question_summary_drafts_gaps_check",
      sql`json_valid(${table.gaps}) and json_type(${table.gaps}) = 'array'`
    ),
    check(
      "ai_question_summary_drafts_imported_check",
      sql`(${table.importedAt} is null) = (${table.importedByName} is null)`
    ),
  ]
);
