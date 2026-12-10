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
  BILL_DELIBERATION_STEPS,
  BILL_KINDS,
  BILL_NUMBER_SERIES,
  BILL_PUBLISH_STATUSES,
  BILL_RESULTS,
  BILL_SUBMITTER_BY_SERIES,
  BILL_SUBMITTERS,
  COMMITTEE_STEPS,
  RESULT_STEPS,
} from "#src/features/bills/shared/types/bill-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { isIsoDateOrNull, isOneOf, literal } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 議案。会期・番号の区分・連番の組で一意（取り込みで重複させないための鍵）。
 * 上程日・議決日・議決結果は、県議会のページの一覧に出る要約。
 * 委員会への付託などの細かい経過は bill_deliberation_steps に持つ。
 * 日付は `YYYY-MM-DD` の文字列で持つ。
 */
export const bills = sqliteTable(
  "bills",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => assemblySessions.id, { onDelete: "restrict" }),
    numberSeries: text("number_series", { enum: BILL_NUMBER_SERIES }).notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    kind: text("kind", { enum: BILL_KINDS }).notNull().default("unknown"),
    // 管理者が種類を手で直したか。直した種類は、取り込みで上書きしない。
    kindSetManually: integer("kind_set_manually", { mode: "boolean" })
      .notNull()
      .default(false),
    submitter: text("submitter", { enum: BILL_SUBMITTERS }).notNull(),
    // 委員会提出議案を出した委員会の名前（例: 農政林務委員会）。
    submittingCommittee: text("submitting_committee"),
    introducedOn: text("introduced_on"),
    decidedOn: text("decided_on"),
    result: text("result", { enum: BILL_RESULTS }),
    // 県議会サイトの、この議案が載っているページ。
    sourceUrl: text("source_url").notNull(),
    publishStatus: text("publish_status", { enum: BILL_PUBLISH_STATUSES })
      .notNull()
      .default("draft"),
    // 公開した日時（更新情報のフィードの「議案を公開」に使う）。下書きのあいだは空。
    // 非公開に戻すと空にし、もう一度公開すると、その日時を入れる。
    publishedAt: text("published_at"),
    // 議決日・議決の結果を、公開中に書き換えた日時（変更の候補の反映と、管理画面での編集）。
    // 更新情報のフィードの「議決結果」に使う。公開の前に入った議決は、公開した日時で出す。
    resultUpdatedAt: text("result_updated_at"),
    // 「注目の議案」に指定した日時。指定していなければ空。運営者の編集上の判断で、
    // トップに新しく指定した順に出す（公開している議案だけ）。下書きのまま指定してもよい。
    featuredAt: text("featured_at"),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("bills_session_number_unique").on(
      table.sessionId,
      table.numberSeries,
      table.number
    ),
    check(
      "bills_number_series_check",
      isOneOf(table.numberSeries, BILL_NUMBER_SERIES)
    ),
    check("bills_number_check", sql`${table.number} >= 1`),
    check("bills_title_check", sql`length(trim(${table.title})) > 0`),
    check("bills_kind_check", isOneOf(table.kind, BILL_KINDS)),
    check("bills_submitter_check", isOneOf(table.submitter, BILL_SUBMITTERS)),
    check(
      "bills_submitter_by_series_check",
      sql.join(
        BILL_NUMBER_SERIES.map(
          (series) =>
            sql`(${table.numberSeries} = ${literal(series)} and ${table.submitter} = ${literal(BILL_SUBMITTER_BY_SERIES[series])})`
        ),
        sql` or `
      )
    ),
    check(
      "bills_submitting_committee_check",
      sql`${table.submittingCommittee} is null or ${table.submitter} = ${literal("committee")}`
    ),
    check("bills_introduced_on_check", isIsoDateOrNull(table.introducedOn)),
    check("bills_decided_on_check", isIsoDateOrNull(table.decidedOn)),
    check(
      "bills_decided_after_introduced_check",
      sql`${table.introducedOn} is null or ${table.decidedOn} is null or ${table.decidedOn} >= ${table.introducedOn}`
    ),
    check("bills_result_check", isOneOf(table.result, BILL_RESULTS)),
    // 議決の結果と議決日は、両方あるか両方ないか。
    check(
      "bills_result_decided_on_check",
      sql`(${table.result} is null) = (${table.decidedOn} is null)`
    ),
    check(
      "bills_publish_status_check",
      isOneOf(table.publishStatus, BILL_PUBLISH_STATUSES)
    ),
  ]
);

/**
 * 議案の審議の経過（上程 → 委員会付託 → 委員会採決 → 本会議採決）。
 * 予算案は複数の委員会に付託されるので、同じ段階が何行あってもよい。
 * 継続審査になった議案は、のちの会期の採決もここに足す。
 */
export const billDeliberationSteps = sqliteTable(
  "bill_deliberation_steps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    billId: integer("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    step: text("step", { enum: BILL_DELIBERATION_STEPS }).notNull(),
    occurredOn: text("occurred_on").notNull(),
    // 付託先・採決した委員会の名前。委員会の段階だけに入れる。
    committeeName: text("committee_name"),
    // 採決の結果。採決の段階だけに入れる。
    result: text("result", { enum: BILL_RESULTS }),
    createdAt: text("created_at").notNull().default(NOW),
  },
  (table) => [
    index("bill_deliberation_steps_bill_id_idx").on(table.billId),
    check(
      "bill_deliberation_steps_step_check",
      isOneOf(table.step, BILL_DELIBERATION_STEPS)
    ),
    check(
      "bill_deliberation_steps_occurred_on_check",
      isIsoDateOrNull(table.occurredOn)
    ),
    check(
      "bill_deliberation_steps_committee_name_check",
      sql`(${isOneOf(table.step, COMMITTEE_STEPS)}) = (${table.committeeName} is not null)`
    ),
    check(
      "bill_deliberation_steps_result_check",
      isOneOf(table.result, BILL_RESULTS)
    ),
    check(
      "bill_deliberation_steps_result_step_check",
      sql`(${isOneOf(table.step, RESULT_STEPS)}) = (${table.result} is not null)`
    ),
  ]
);
