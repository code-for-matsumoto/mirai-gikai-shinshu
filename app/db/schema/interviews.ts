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
  INTERVIEW_AI_CHECK_STATUSES,
  INTERVIEW_REQUEST_KINDS,
  INTERVIEW_REQUEST_OUTCOMES,
  INTERVIEW_REVIEW_STATUSES,
  INTERVIEW_STANCES,
  INTERVIEW_STATUSES,
  type InterviewAiFlag,
  type InterviewTurnRole,
} from "#src/features/bill-interviews/shared/types/interview-values.ts";
import {
  MAX_INTERVIEW_GOAL_LENGTH,
  MAX_INTERVIEW_PILLARS,
  MAX_INTERVIEW_QUESTIONS,
  MAX_INTERVIEW_SUMMARY_LENGTH,
  MIN_INTERVIEW_PILLARS,
  MIN_INTERVIEW_QUESTIONS,
} from "#src/features/bill-interviews/shared/utils/interview-settings.ts";
import { AI_DRAFT_RUN_STATUSES } from "#src/features/ai-drafts/shared/types/ai-draft-values.ts";
import {
  INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES,
  INTERVIEW_REPORT_PUBLISH_STATUSES,
  type InterviewReportContent,
  type InterviewReportStats,
} from "#src/features/bill-interviews/shared/types/interview-report-values.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/** 対話の1つの発言（回答の本文）。 */
export type InterviewTurn = { role: InterviewTurnRole; content: string };

/**
 * AI インタビュー（#88）の、議案ごとの設定。管理者が開く・閉じる（既定は閉じている）。
 * - goal: 聞きたいこと（運営者が、この議案で何を知りたいか）。AI の質問の材料にし、
 *   公開ページにも出す
 * - pillars: 質問の柱（3〜5個の文の配列）。AI に案を作らせ、管理者が直して保存する
 * 開いているときは、聞きたいことと柱（3〜5個）がそろっていること（CHECK 制約）。
 * 公開している議案で、公開している解説があることは、開く操作で確かめる。
 */
export const billInterviews = sqliteTable(
  "bill_interviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    status: text("status", { enum: INTERVIEW_STATUSES })
      .notNull()
      .default("closed"),
    goal: text("goal").notNull().default(""),
    pillars: text("pillars", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    // 最後に開いた・閉じた日時と管理者（そのときの名前）。
    openedAt: text("opened_at"),
    closedAt: text("closed_at"),
    updatedByName: text("updated_by_name"),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("bill_interviews_bill_id_unique").on(table.billId),
    index("bill_interviews_status_idx").on(table.status),
    check(
      "bill_interviews_status_check",
      isOneOf(table.status, INTERVIEW_STATUSES)
    ),
    check(
      "bill_interviews_goal_check",
      sql`length(${table.goal}) <= ${sql.raw(String(MAX_INTERVIEW_GOAL_LENGTH))}`
    ),
    check(
      "bill_interviews_pillars_check",
      sql`json_valid(${table.pillars}) and json_type(${table.pillars}) = 'array' and json_array_length(${table.pillars}) <= ${sql.raw(String(MAX_INTERVIEW_PILLARS))}`
    ),
    check(
      "bill_interviews_open_check",
      sql`${table.status} <> 'open' or (length(trim(${table.goal})) > 0 and json_array_length(${table.pillars}) >= ${sql.raw(String(MIN_INTERVIEW_PILLARS))} and ${table.openedAt} is not null)`
    ),
  ]
);

/**
 * AI インタビューの回答。参加者が「送る」を押したものだけを保存する（「やめる」と、
 * 送る前の対話は保存しない）。期間を決めずに保存し、管理者が1件ずつ消せる
 * （2026-12-11 に運営者が決めた）。公開しない。読むのは管理画面だけ。
 *
 * 名前・連絡先・IP アドレス・User-Agent・リファラ・Cookie の値（そのハッシュも）は持たない。
 * 持つのは、対話の本文（AI の質問と参加者の答え）・AI の要約・任意の立場・同意した文面の版・
 * 受け付けた日時と、AI の確認の印・管理者の判断だけ。列を足すときは、運営者に確かめ、
 * 先にプライバシーポリシーを書き換える。
 * 本文は、ログ・エラーの文言・audit_logs・更新情報のフィード・外のサービスに出さない。
 */
export const interviewResponses = sqliteTable(
  "interview_responses",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    interviewId: integer("interview_id")
      .notNull()
      .references(() => billInterviews.id, { onDelete: "cascade" }),
    transcript: text("transcript", { mode: "json" })
      .$type<InterviewTurn[]>()
      .notNull(),
    summary: text("summary").notNull(),
    stance: text("stance", { enum: INTERVIEW_STANCES }),
    consentVersion: text("consent_version").notNull(),
    // 参加者の答えの数（一覧に出す）。
    answerCount: integer("answer_count").notNull(),
    submittedAt: text("submitted_at").notNull().default(NOW),
    aiCheckStatus: text("ai_check_status", {
      enum: INTERVIEW_AI_CHECK_STATUSES,
    })
      .notNull()
      .default("pending"),
    aiFlags: text("ai_flags", { mode: "json" })
      .$type<InterviewAiFlag[]>()
      .notNull()
      .default(sql`'[]'`),
    aiCheckedAt: text("ai_checked_at"),
    // 確認できなかったときのエラーの種類（こちらで作る短い文）。
    aiCheckErrorKind: text("ai_check_error_kind"),
    reviewStatus: text("review_status", { enum: INTERVIEW_REVIEW_STATUSES })
      .notNull()
      .default("pending"),
    reviewedAt: text("reviewed_at"),
    reviewedByUserId: text("reviewed_by_user_id"),
    reviewedByName: text("reviewed_by_name"),
  },
  (table) => [
    index("interview_responses_interview_idx").on(
      table.interviewId,
      table.reviewStatus,
      table.submittedAt
    ),
    index("interview_responses_review_idx").on(
      table.reviewStatus,
      table.submittedAt
    ),
    check(
      "interview_responses_stance_check",
      isOneOf(table.stance, INTERVIEW_STANCES)
    ),
    check(
      "interview_responses_ai_check_status_check",
      isOneOf(table.aiCheckStatus, INTERVIEW_AI_CHECK_STATUSES)
    ),
    check(
      "interview_responses_review_status_check",
      isOneOf(table.reviewStatus, INTERVIEW_REVIEW_STATUSES)
    ),
    check(
      "interview_responses_transcript_check",
      sql`json_valid(${table.transcript}) and json_type(${table.transcript}) = 'array' and json_array_length(${table.transcript}) between ${sql.raw(String(MIN_INTERVIEW_QUESTIONS * 2))} and ${sql.raw(String(MAX_INTERVIEW_QUESTIONS * 2))}`
    ),
    check(
      "interview_responses_answer_count_check",
      sql`${table.answerCount} between ${sql.raw(String(MIN_INTERVIEW_QUESTIONS))} and ${sql.raw(String(MAX_INTERVIEW_QUESTIONS))}`
    ),
    check(
      "interview_responses_summary_check",
      sql`length(trim(${table.summary})) > 0 and length(${table.summary}) <= ${sql.raw(String(MAX_INTERVIEW_SUMMARY_LENGTH))}`
    ),
    check(
      "interview_responses_consent_version_check",
      sql`length(${table.consentVersion}) between 1 and 20`
    ),
    check(
      "interview_responses_ai_flags_check",
      sql`json_valid(${table.aiFlags}) and json_type(${table.aiFlags}) = 'array'`
    ),
    check(
      "interview_responses_ai_check_error_kind_check",
      sql`${table.aiCheckErrorKind} is null or length(${table.aiCheckErrorKind}) <= 100`
    ),
    check(
      "interview_responses_reviewed_check",
      sql`(${table.reviewStatus} = 'pending') = (${table.reviewedAt} is null)`
    ),
  ]
);

/**
 * AI インタビューの使った量の記録（呼び出し1回・受け付け1回ごと）。本文は持たない
 * （対話・要約・プロンプト・モデルが返した文を入れない）。
 * - session_hash: Cookie の値（乱数）の SHA-256。回数の上限（1時間・24時間）を数えるためだけに
 *   使い、24時間たったら消す。回答（interview_responses）には持たせない（送ったあとに、
 *   どの回答がだれのものかを見分けられないようにするため）
 * - 行そのものは INTERVIEW_REQUEST_RETENTION_DAYS（90日）たったら消す
 */
export const interviewRequests = sqliteTable(
  "interview_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // どのインタビューか。インタビューが消えても、使った量の記録は残す。
    interviewId: integer("interview_id").references(() => billInterviews.id, {
      onDelete: "set null",
    }),
    kind: text("kind", { enum: INTERVIEW_REQUEST_KINDS }).notNull(),
    sessionHash: text("session_hash"),
    // LLM を呼ばないもの（submit）は空。
    modelId: text("model_id"),
    outcome: text("outcome", { enum: INTERVIEW_REQUEST_OUTCOMES })
      .notNull()
      .default("running"),
    errorKind: text("error_kind"),
    createdAt: text("created_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    durationMs: integer("duration_ms"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    cacheReadTokens: integer("cache_read_tokens"),
    cacheWriteTokens: integer("cache_write_tokens"),
    reasoningTokens: integer("reasoning_tokens"),
    estimatedCostMicroUsd: integer("estimated_cost_micro_usd"),
  },
  (table) => [
    index("interview_requests_created_at_idx").on(table.createdAt),
    index("interview_requests_session_created_at_idx").on(
      table.sessionHash,
      table.createdAt
    ),
    check(
      "interview_requests_kind_check",
      isOneOf(table.kind, INTERVIEW_REQUEST_KINDS)
    ),
    check(
      "interview_requests_outcome_check",
      isOneOf(table.outcome, INTERVIEW_REQUEST_OUTCOMES)
    ),
    check(
      "interview_requests_session_hash_check",
      sql`${table.sessionHash} is null or length(${table.sessionHash}) = 64`
    ),
    check(
      "interview_requests_error_kind_check",
      sql`${table.errorKind} is null or length(${table.errorKind}) <= 100`
    ),
  ]
);

/**
 * AI インタビューのサイト全体の設定（1行だけ。id は 1）。
 * accepting が 0 のあいだは、どのインタビューも受け付けない（選挙の期間などのため。
 * 2026-12-11 に運営者が決めた）。行がないときは、受け付けているとみなす。
 */
export const interviewSettings = sqliteTable(
  "interview_settings",
  {
    id: integer("id").primaryKey(),
    accepting: integer("accepting", { mode: "boolean" })
      .notNull()
      .default(true),
    updatedAt: text("updated_at").notNull().default(NOW),
    updatedByName: text("updated_by_name"),
  },
  (table) => [
    check("interview_settings_single_row_check", sql`${table.id} = 1`),
  ]
);

/**
 * AI インタビューの集計レポート（#89）。インタビューに1つ。管理者が「レポートを作らせる」を
 * 押して、AI がまとめたものが入る（自動では作らない）。公開する前に、管理者が読み、直し、
 * 確かめる項目にチェックして公開する（自動で公開しない）。
 *
 * 書きかけの版（content・stats・material_response_ids）と、公開した版（published_ の列）を
 * 分けて持つ（議案の解説・質問の要約と同じ）。作り直しても、公開した版は公開し直すまで変わらない。
 * - stats: 材料にした回答の数・期間・立場ごとの数（DB から数える。AI に数えさせない）
 * - material_response_ids: 材料にした回答の番号（管理画面で、写しの疑いを確かめるため。
 *   回答の本文は持たない）
 * 回答の文はそのまま入れない（写しの疑いは、管理画面と公開の操作で確かめる）。
 */
export const interviewReports = sqliteTable(
  "interview_reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    interviewId: integer("interview_id")
      .notNull()
      .references(() => billInterviews.id, { onDelete: "cascade" }),
    // 書きかけの版。
    content: text("content", { mode: "json" })
      .$type<InterviewReportContent>()
      .notNull(),
    stats: text("stats", { mode: "json" })
      .$type<InterviewReportStats>()
      .notNull(),
    materialResponseIds: text("material_response_ids", { mode: "json" })
      .$type<number[]>()
      .notNull(),
    // 書きかけの版を最後に AI が作った日時とモデル。
    generatedAt: text("generated_at").notNull(),
    modelId: text("model_id").notNull(),
    publishStatus: text("publish_status", {
      enum: INTERVIEW_REPORT_PUBLISH_STATUSES,
    })
      .notNull()
      .default("draft"),
    // 公開した版。公開しているときだけ入る。
    publishedContent: text("published_content", {
      mode: "json",
    }).$type<InterviewReportContent>(),
    publishedStats: text("published_stats", {
      mode: "json",
    }).$type<InterviewReportStats>(),
    // 公開した版を最後に写した日時と、はじめて公開した日時。
    publishedAt: text("published_at"),
    firstPublishedAt: text("first_published_at"),
    // 書きかけの版の版数。AI が作り直す・管理者が保存するたびに1増える。
    // 公開するときに、確かめた版と同じかを見る。
    revision: integer("revision").notNull().default(1),
    // 最後に書きかけの版を保存した管理者（そのときの名前）。AI が作り直すと空に戻る。
    editedByName: text("edited_by_name"),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("interview_reports_interview_unique").on(table.interviewId),
    check(
      "interview_reports_publish_status_check",
      isOneOf(table.publishStatus, INTERVIEW_REPORT_PUBLISH_STATUSES)
    ),
    check(
      "interview_reports_content_check",
      sql`json_valid(${table.content}) and json_type(${table.content}) = 'object'`
    ),
    check(
      "interview_reports_stats_check",
      sql`json_valid(${table.stats}) and json_type(${table.stats}) = 'object' and json_extract(${table.stats}, '$.responseCount') > 0`
    ),
    check(
      "interview_reports_material_check",
      sql`json_valid(${table.materialResponseIds}) and json_type(${table.materialResponseIds}) = 'array' and json_array_length(${table.materialResponseIds}) > 0`
    ),
    // 公開しているときは、公開した版がそろっている。下書きのときは、公開した版がない。
    check(
      "interview_reports_published_version_check",
      sql`(${table.publishStatus} = 'published') = (${table.publishedContent} is not null and ${table.publishedStats} is not null and ${table.publishedAt} is not null and ${table.firstPublishedAt} is not null)`
    ),
    check(
      "interview_reports_published_content_check",
      sql`${table.publishedContent} is null or (json_valid(${table.publishedContent}) and json_type(${table.publishedContent}) = 'object')`
    ),
    // 公開した版は、材料にした回答が INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES 件以上
    // （少ないと1人ずつの声に近くなるため。2026-12-12 に運営者が決めた）。
    check(
      "interview_reports_published_stats_check",
      sql`${table.publishedStats} is null or (json_valid(${table.publishedStats}) and json_type(${table.publishedStats}) = 'object' and json_extract(${table.publishedStats}, '$.responseCount') >= ${sql.raw(String(INTERVIEW_REPORT_MIN_PUBLISH_RESPONSES))})`
    ),
  ]
);

/**
 * AI にレポートを作らせた実行（Workflow の1回分）の記録。question_summary_runs と同じ形。
 * 状態・起動した管理者・モデル・材料にした回答の番号と数・材料の文字数・使った量・費用の目安・
 * かかった時間を残す。回答の本文・プロンプト・モデルが返した本文は入れない。
 * 失敗の内容（error_message）には、こちらで決めた文と、エラーの種類だけを入れる。
 *
 * 材料は、起動したときに「含める」だった回答の番号（response_ids）。Workflow は、その中で
 * いまも「含める」の回答だけを DB から読む（回答の本文を Workflow の引数に入れない）。
 */
export const interviewReportRuns = sqliteTable(
  "interview_report_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    interviewId: integer("interview_id")
      .notNull()
      .references(() => billInterviews.id, { onDelete: "cascade" }),
    workflowInstanceId: text("workflow_instance_id").notNull(),
    status: text("status", { enum: AI_DRAFT_RUN_STATUSES })
      .notNull()
      .default("running"),
    modelId: text("model_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    actorName: text("actor_name").notNull(),
    responseIds: text("response_ids", { mode: "json" })
      .$type<number[]>()
      .notNull(),
    // 材料にした回答の数と、要約と対話の文字数の合計（本文そのものは入れない）。
    responseCount: integer("response_count").notNull(),
    materialLength: integer("material_length").notNull(),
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
    uniqueIndex("interview_report_runs_instance_unique").on(
      table.workflowInstanceId
    ),
    // 実行中の実行は、1つのインタビューに1つまで。
    uniqueIndex("interview_report_runs_running_unique")
      .on(table.interviewId)
      .where(sql`${table.status} = 'running'`),
    index("interview_report_runs_interview_started_at_idx").on(
      table.interviewId,
      table.startedAt
    ),
    index("interview_report_runs_started_at_idx").on(table.startedAt),
    check(
      "interview_report_runs_status_check",
      isOneOf(table.status, AI_DRAFT_RUN_STATUSES)
    ),
    check(
      "interview_report_runs_finished_at_check",
      sql`(${table.status} = 'running') = (${table.finishedAt} is null)`
    ),
    check(
      "interview_report_runs_error_check",
      sql`(${table.status} = 'failed') = (${table.errorMessage} is not null)`
    ),
    check(
      "interview_report_runs_response_ids_check",
      sql`json_valid(${table.responseIds}) and json_type(${table.responseIds}) = 'array'`
    ),
  ]
);
