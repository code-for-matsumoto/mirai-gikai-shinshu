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
  BILL_CHANGE_CANDIDATE_STATUSES,
  type BillFieldChange,
} from "#src/features/assembly-site/shared/types/bill-change-candidate-values.ts";
import {
  FETCH_OUTCOMES,
  FETCHED_PAGE_KINDS,
} from "#src/features/assembly-site/shared/types/fetch-record-values.ts";
import {
  IMPORT_RUN_STATUSES,
  IMPORT_RUN_TARGETS,
  IMPORT_RUN_TRIGGERS,
} from "#src/features/assembly-site/shared/types/import-run-values.ts";
import type { SessionTerm } from "#src/features/assembly-site/shared/types/assembly-site-pages.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { bills } from "./bills.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 県議会サイトの取得記録。取得するたびに1行足す。ページの本文は保存しない。
 * 更新の検知（内容のハッシュ）と、出典の「最終確認日」の表示に使う。
 */
export const fetchRecords = sqliteTable(
  "fetch_records",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    url: text("url").notNull(),
    pageKind: text("page_kind", { enum: FETCHED_PAGE_KINDS }).notNull(),
    // 会期のページ・会期日程・議案の一覧なら、その会期。名簿のページは空。
    sessionId: integer("session_id").references(() => assemblySessions.id, {
      onDelete: "set null",
    }),
    fetchedAt: text("fetched_at").notNull().default(NOW),
    // 通信に失敗したときは空。
    httpStatus: integer("http_status"),
    // 本文の SHA-256（16進）。本文を受け取れなかったときは空。
    contentHash: text("content_hash"),
    // 前回うまく読めたときから、本文が変わったか。本文がなければ空。
    changed: integer("changed", { mode: "boolean" }),
    outcome: text("outcome", { enum: FETCH_OUTCOMES }).notNull(),
    // 失敗の種類（ParseErrorKind など）と内容。
    errorKind: text("error_kind"),
    errorMessage: text("error_message"),
    // 反映した件数など（JSON）。
    summary: text("summary", { mode: "json" }).$type<Record<string, unknown>>(),
  },
  (table) => [
    index("fetch_records_url_fetched_at_idx").on(table.url, table.fetchedAt),
    check(
      "fetch_records_page_kind_check",
      isOneOf(table.pageKind, FETCHED_PAGE_KINDS)
    ),
    check(
      "fetch_records_outcome_check",
      isOneOf(table.outcome, FETCH_OUTCOMES)
    ),
    check(
      "fetch_records_changed_check",
      sql`${table.changed} is null or ${table.changed} in (0, 1)`
    ),
    check(
      "fetch_records_error_check",
      sql`(${table.outcome} = 'succeeded') = (${table.errorKind} is null)`
    ),
    check(
      "fetch_records_summary_check",
      sql`${table.summary} is null or json_valid(${table.summary})`
    ),
  ]
);

/**
 * 公開済みの議案について、県議会サイトの内容が DB と違うときに残す「変更の候補」。
 * 公開済みの議案は取り込みで書き換えず、管理者が反映する・しないを選ぶ。
 * changes は、どの列が何から何に変わるかの配列（JSON）。
 */
export const billChangeCandidates = sqliteTable(
  "bill_change_candidates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    changes: text("changes", { mode: "json" })
      .notNull()
      .$type<BillFieldChange[]>(),
    // 違いを見つけたページ。
    sourceUrl: text("source_url").notNull(),
    status: text("status", { enum: BILL_CHANGE_CANDIDATE_STATUSES })
      .notNull()
      .default("pending"),
    detectedAt: text("detected_at").notNull().default(NOW),
    resolvedAt: text("resolved_at"),
  },
  (table) => [
    index("bill_change_candidates_bill_id_idx").on(table.billId),
    // 判断待ちの候補は、1つの議案に1つまで。
    uniqueIndex("bill_change_candidates_pending_unique")
      .on(table.billId)
      .where(sql`${table.status} = 'pending'`),
    check(
      "bill_change_candidates_status_check",
      isOneOf(table.status, BILL_CHANGE_CANDIDATE_STATUSES)
    ),
    check(
      "bill_change_candidates_changes_check",
      sql`json_valid(${table.changes}) and json_type(${table.changes}) = 'array' and json_array_length(${table.changes}) > 0`
    ),
    check(
      "bill_change_candidates_resolved_at_check",
      sql`(${table.status} = 'pending') = (${table.resolvedAt} is null)`
    ),
  ]
);

/**
 * 取り込みの実行（Workflow の1回分）の記録。定期実行と手での起動の両方を残す。
 * 管理画面で、実行中か・終わったか・失敗したかを見せ、二重の起動を止めるのに使う。
 * ページごとの結果は fetch_records に残る。
 */
export const assemblySiteImportRuns = sqliteTable(
  "assembly_site_import_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Workflow のインスタンスの ID。進み具合を Workflow に問い合わせるのに使う。
    workflowInstanceId: text("workflow_instance_id").notNull(),
    trigger: text("trigger", { enum: IMPORT_RUN_TRIGGERS }).notNull(),
    // 何を読んだか（会期と議案か、名簿か）。
    target: text("target", { enum: IMPORT_RUN_TARGETS })
      .notNull()
      .default("bills"),
    // 会期を指定して読んだときの会期。指定しなければ空（開会中と閉会直後の会期を読む）。
    terms: text("terms", { mode: "json" }).$type<SessionTerm[]>(),
    status: text("status", { enum: IMPORT_RUN_STATUSES })
      .notNull()
      .default("running"),
    startedAt: text("started_at").notNull().default(NOW),
    finishedAt: text("finished_at"),
    // 取得したページの数など（JSON）。
    result: text("result", { mode: "json" }).$type<Record<string, unknown>>(),
    errorMessage: text("error_message"),
  },
  (table) => [
    uniqueIndex("assembly_site_import_runs_instance_unique").on(
      table.workflowInstanceId
    ),
    index("assembly_site_import_runs_started_at_idx").on(table.startedAt),
    check(
      "assembly_site_import_runs_trigger_check",
      isOneOf(table.trigger, IMPORT_RUN_TRIGGERS)
    ),
    check(
      "assembly_site_import_runs_target_check",
      isOneOf(table.target, IMPORT_RUN_TARGETS)
    ),
    check(
      "assembly_site_import_runs_status_check",
      isOneOf(table.status, IMPORT_RUN_STATUSES)
    ),
    check(
      "assembly_site_import_runs_finished_at_check",
      sql`(${table.status} = 'running') = (${table.finishedAt} is null)`
    ),
    check(
      "assembly_site_import_runs_terms_check",
      sql`${table.terms} is null or (json_valid(${table.terms}) and json_type(${table.terms}) = 'array')`
    ),
    check(
      "assembly_site_import_runs_result_check",
      sql`${table.result} is null or json_valid(${table.result})`
    ),
  ]
);
