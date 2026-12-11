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
  AI_DRAFT_BATCH_ITEM_STATUSES,
  AI_DRAFT_BATCH_STATUSES,
  AI_DRAFT_BATCH_STOP_REASONS,
  AI_DRAFT_MATERIAL_COVERAGES,
} from "#src/features/ai-drafts/shared/types/ai-draft-batch-values.ts";
import {
  AI_DRAFT_RUN_STATUSES,
  type AiDraftClaim,
  type AiDraftSource,
} from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import { EXPLANATION_LEVELS } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * AI に解説の下書きを作らせた実行（Workflow の1回分）の記録。
 * 状態・起動した管理者・モデル・使った量（トークン数）・おおよその費用・かかった時間を残す。
 * プロンプト、出典の本文、モデルが返した本文は、ここに入れない。
 * 失敗の内容（error_message）には、こちらで決めた文と、エラーの種類だけを入れる。
 * 管理者は、アカウントが消えても分かるように、名前を写して残す。
 * 会期の議案をまとめて作らせたとき（ai_draft_batches）も、議案ごとに1行ずつ残し、batch_id で
 * まとめての実行と結びつける（今月の量と記録の一覧に、そのまま入るように）。
 */
export const aiDraftRuns = sqliteTable(
  "ai_draft_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    // Workflow のインスタンスの ID。状態を Workflow に問い合わせるのに使う。
    // まとめての実行の議案ごとの実行は、まとめての実行のインスタンスの ID に「:議案の ID」を
    // 付けたもの（Workflow のインスタンスではない。状態は、まとめての実行の側で確かめる）。
    workflowInstanceId: text("workflow_instance_id").notNull(),
    // まとめての実行の1件として作ったときの、まとめての実行。1議案ずつ起動したものは空。
    // 出典の本文は、ai_draft_source_texts ではなく ai_draft_batch_source_texts から読む。
    batchId: integer("batch_id").references(() => aiDraftBatches.id, {
      onDelete: "set null",
    }),
    status: text("status", { enum: AI_DRAFT_RUN_STATUSES })
      .notNull()
      .default("running"),
    modelId: text("model_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    // 渡した出典の名前・出した者・URL・確かめた日（本文は入れない）。
    sources: text("sources", { mode: "json" })
      .$type<AiDraftSource[]>()
      .notNull(),
    // 渡した出典の本文の合計の文字数（本文そのものは入れない）。
    sourceTextLength: integer("source_text_length").notNull(),
    startedAt: text("started_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    // LLM の呼び出しにかかった時間（ミリ秒）。
    durationMs: integer("duration_ms"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    cacheWriteTokens: integer("cache_write_tokens"),
    reasoningTokens: integer("reasoning_tokens"),
    // おおよその費用（100万分の1ドル）。単価のないモデルは空。
    estimatedCostMicroUsd: integer("estimated_cost_micro_usd"),
    errorMessage: text("error_message"),
  },
  (table) => [
    uniqueIndex("ai_draft_runs_instance_unique").on(table.workflowInstanceId),
    // 実行中の実行は、1つの議案に1つまで（同じ議案の下書きを、重ねて作らないため）。
    uniqueIndex("ai_draft_runs_running_unique")
      .on(table.billId)
      .where(sql`${table.status} = 'running'`),
    index("ai_draft_runs_bill_started_at_idx").on(
      table.billId,
      table.startedAt
    ),
    index("ai_draft_runs_started_at_idx").on(table.startedAt),
    index("ai_draft_runs_batch_id_idx").on(table.batchId),
    check(
      "ai_draft_runs_status_check",
      isOneOf(table.status, AI_DRAFT_RUN_STATUSES)
    ),
    check(
      "ai_draft_runs_finished_at_check",
      sql`(${table.status} = 'running') = (${table.finishedAt} is null)`
    ),
    check(
      "ai_draft_runs_error_check",
      sql`(${table.status} = 'failed') = (${table.errorMessage} is not null)`
    ),
    check(
      "ai_draft_runs_sources_check",
      sql`json_valid(${table.sources}) and json_type(${table.sources}) = 'array' and json_array_length(${table.sources}) > 0`
    ),
  ]
);

/**
 * 実行の間だけ置く、出典の本文（管理者が貼った文）。Workflow が読み、実行が終わったら
 * （できても失敗しても）消す。公開しない。Workflow の引数には本文を入れず、ここから読む
 * （Workflow の引数と結果は、Cloudflare に何日か残るため）。
 */
export const aiDraftSourceTexts = sqliteTable(
  "ai_draft_source_texts",
  {
    runId: integer("run_id")
      .primaryKey()
      .references(() => aiDraftRuns.id, { onDelete: "cascade" }),
    // 出典の本文。ai_draft_runs.sources と同じ順。
    texts: text("texts", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    check(
      "ai_draft_source_texts_texts_check",
      sql`json_valid(${table.texts}) and json_type(${table.texts}) = 'array'`
    ),
  ]
);

/**
 * AI が作った解説の下書き（候補）。実行ごとに、詳しさ（ふつう・くわしく）ごとに1つ。
 * 解説の書きかけの版（bill_explanations）とは別に持ち、管理者が見て「取り込む」と、
 * 書きかけの版に写る（人が書いている内容を、黙って上書きしないため）。公開ページには出ない。
 * claims は出典との対応、gaps は出典にない・確かめられなかったことの一覧。
 */
export const aiExplanationDrafts = sqliteTable(
  "ai_explanation_drafts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    runId: integer("run_id")
      .notNull()
      .references(() => aiDraftRuns.id, { onDelete: "cascade" }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    level: text("level", { enum: EXPLANATION_LEVELS }).notNull(),
    headline: text("headline").notNull(),
    summary: text("summary").notNull(),
    body: text("body").notNull(),
    claims: text("claims", { mode: "json" }).$type<AiDraftClaim[]>().notNull(),
    gaps: text("gaps", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().default(NOW),
    // 解説の書きかけの版に取り込んだ日時と、取り込んだ管理者。
    importedAt: text("imported_at"),
    importedByName: text("imported_by_name"),
  },
  (table) => [
    uniqueIndex("ai_explanation_drafts_run_level_unique").on(
      table.runId,
      table.level
    ),
    index("ai_explanation_drafts_bill_level_idx").on(table.billId, table.level),
    check(
      "ai_explanation_drafts_level_check",
      isOneOf(table.level, EXPLANATION_LEVELS)
    ),
    check(
      "ai_explanation_drafts_claims_check",
      sql`json_valid(${table.claims}) and json_type(${table.claims}) = 'array'`
    ),
    check(
      "ai_explanation_drafts_gaps_check",
      sql`json_valid(${table.gaps}) and json_type(${table.gaps}) = 'array'`
    ),
    check(
      "ai_explanation_drafts_imported_check",
      sql`(${table.importedAt} is null) = (${table.importedByName} is null)`
    ),
  ]
);

/**
 * 会期の議案の解説の下書きを、AI にまとめて作らせた実行（Workflow の1回分）の記録。
 * 状態・起動した管理者・会期・対象の件数・できた／失敗した／飛ばした件数・使った量の合計・
 * 費用の目安の合計と上限・止めたかを残す。貼った資料の本文、プロンプト、モデルが返した文は、
 * ここに入れない（本文は実行の間だけ ai_draft_batch_source_texts に置く）。
 * 議案ごとの実行は ai_draft_runs に1行ずつ残る（batch_id）。
 */
export const aiDraftBatches = sqliteTable(
  "ai_draft_batches",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => assemblySessions.id, { onDelete: "cascade" }),
    // Workflow のインスタンスの ID。状態を Workflow に問い合わせるのに使う。
    workflowInstanceId: text("workflow_instance_id").notNull(),
    status: text("status", { enum: AI_DRAFT_BATCH_STATUSES })
      .notNull()
      .default("running"),
    stopReason: text("stop_reason", { enum: AI_DRAFT_BATCH_STOP_REASONS }),
    modelId: text("model_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    // 貼った資料の名前・出した者・URL・確かめた日（本文は入れない）。
    sources: text("sources", { mode: "json" })
      .$type<AiDraftSource[]>()
      .notNull(),
    // 貼った資料の本文の合計の文字数（本文そのものは入れない）。
    sourceTextLength: integer("source_text_length").notNull(),
    targetCount: integer("target_count").notNull(),
    succeededCount: integer("succeeded_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    reasoningTokens: integer("reasoning_tokens").notNull().default(0),
    // 費用の目安の合計（100万分の1ドル）。単価のないモデルの分は入らない。
    estimatedCostMicroUsd: integer("estimated_cost_micro_usd")
      .notNull()
      .default(0),
    // 費用の目安の上限（100万分の1ドル）。合計がこれに達したら、残りを作らずに止める。
    costLimitMicroUsd: integer("cost_limit_micro_usd").notNull(),
    // 管理者が「止める」を押した日時と管理者（次の議案から止まる）。
    stopRequestedAt: text("stop_requested_at"),
    stopRequestedByName: text("stop_requested_by_name"),
    startedAt: text("started_at").notNull().default(NOW),
    // 最後に議案の処理が進んだ日時。全体では30分を超えるので、止まったかはこれで見る。
    lastProgressAt: text("last_progress_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    errorMessage: text("error_message"),
  },
  (table) => [
    uniqueIndex("ai_draft_batches_instance_unique").on(
      table.workflowInstanceId
    ),
    // 実行中のまとめての実行は、1つの会期に1つまで。
    uniqueIndex("ai_draft_batches_running_unique")
      .on(table.sessionId)
      .where(sql`${table.status} = 'running'`),
    index("ai_draft_batches_started_at_idx").on(table.startedAt),
    check(
      "ai_draft_batches_status_check",
      isOneOf(table.status, AI_DRAFT_BATCH_STATUSES)
    ),
    check(
      "ai_draft_batches_stop_reason_check",
      sql`(${table.stopReason} is null or ${isOneOf(table.stopReason, AI_DRAFT_BATCH_STOP_REASONS)}) and ((${table.status} = 'stopped') = (${table.stopReason} is not null))`
    ),
    check(
      "ai_draft_batches_finished_at_check",
      sql`(${table.status} = 'running') = (${table.finishedAt} is null)`
    ),
    check(
      "ai_draft_batches_error_check",
      sql`(${table.status} = 'failed') = (${table.errorMessage} is not null)`
    ),
    check(
      "ai_draft_batches_stop_requested_check",
      sql`(${table.stopRequestedAt} is null) = (${table.stopRequestedByName} is null)`
    ),
    check(
      "ai_draft_batches_sources_check",
      sql`json_valid(${table.sources}) and json_type(${table.sources}) = 'array' and json_array_length(${table.sources}) > 0`
    ),
    check("ai_draft_batches_target_count_check", sql`${table.targetCount} > 0`),
  ]
);

/**
 * まとめての実行の間だけ置く、貼った資料の本文。Workflow が議案ごとに読み、実行が終わったら
 * （できても失敗しても、止めても）消す。公開しない。Workflow の引数には本文を入れない。
 */
export const aiDraftBatchSourceTexts = sqliteTable(
  "ai_draft_batch_source_texts",
  {
    batchId: integer("batch_id")
      .primaryKey()
      .references(() => aiDraftBatches.id, { onDelete: "cascade" }),
    // 資料の本文。ai_draft_batches.sources と同じ順。
    texts: text("texts", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    check(
      "ai_draft_batch_source_texts_texts_check",
      sql`json_valid(${table.texts}) and json_type(${table.texts}) = 'array'`
    ),
  ]
);

/**
 * まとめての実行の対象の議案（1件ずつ）。position の順に作る。
 * run_id は、その議案で作った実行（ai_draft_runs）。material_coverage は、できた下書きが
 * 貼った資料に結びつくか（管理者が確かめる順を決めるため）。note は、こちらで決めた文だけ。
 */
export const aiDraftBatchItems = sqliteTable(
  "ai_draft_batch_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: integer("batch_id")
      .notNull()
      .references(() => aiDraftBatches.id, { onDelete: "cascade" }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    status: text("status", { enum: AI_DRAFT_BATCH_ITEM_STATUSES })
      .notNull()
      .default("pending"),
    runId: integer("run_id").references(() => aiDraftRuns.id, {
      onDelete: "set null",
    }),
    materialCoverage: text("material_coverage", {
      enum: AI_DRAFT_MATERIAL_COVERAGES,
    }),
    note: text("note"),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("ai_draft_batch_items_bill_unique").on(
      table.batchId,
      table.billId
    ),
    index("ai_draft_batch_items_batch_position_idx").on(
      table.batchId,
      table.position
    ),
    index("ai_draft_batch_items_bill_id_idx").on(table.billId),
    check(
      "ai_draft_batch_items_status_check",
      isOneOf(table.status, AI_DRAFT_BATCH_ITEM_STATUSES)
    ),
    check(
      "ai_draft_batch_items_coverage_check",
      sql`${table.materialCoverage} is null or ${isOneOf(table.materialCoverage, AI_DRAFT_MATERIAL_COVERAGES)}`
    ),
  ]
);
