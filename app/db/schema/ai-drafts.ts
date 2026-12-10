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
  AI_DRAFT_RUN_STATUSES,
  type AiDraftClaim,
  type AiDraftSource,
} from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import { EXPLANATION_LEVELS } from "#src/features/bill-explanations/shared/types/bill-explanation-values.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * AI に解説の下書きを作らせた実行（Workflow の1回分）の記録。
 * 状態・起動した管理者・モデル・使った量（トークン数）・おおよその費用・かかった時間を残す。
 * プロンプト、出典の本文、モデルが返した本文は、ここに入れない。
 * 失敗の内容（error_message）には、こちらで決めた文と、エラーの種類だけを入れる。
 * 管理者は、アカウントが消えても分かるように、名前を写して残す。
 */
export const aiDraftRuns = sqliteTable(
  "ai_draft_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    // Workflow のインスタンスの ID。状態を Workflow に問い合わせるのに使う。
    workflowInstanceId: text("workflow_instance_id").notNull(),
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
