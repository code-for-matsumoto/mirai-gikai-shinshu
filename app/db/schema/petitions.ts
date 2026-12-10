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
  PETITION_CHANGE_CANDIDATE_STATUSES,
  PETITION_KINDS,
  PETITION_PUBLISH_STATUSES,
  PETITION_RESULTS,
  type PetitionFieldChange,
} from "#src/features/petitions/shared/types/petition-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { isIsoDateOrNull, isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 請願・陳情。付託された会期・区分・受理番号の組で一意（取り込みで重複させないための鍵）。
 * 受理番号・件名・審査の結果は、県議会のページの「請願・陳情」の一覧に出る事実。
 *
 * 請願者・陳情者（出した人や団体）の名前と住所、紹介議員、願いの内容の文章は持たない
 * （AGENTS.md の「扱う情報」、docs/shinshu/editorial-standards.md の 7）。
 * 日付は `YYYY-MM-DD` の文字列で持つ。
 */
export const petitions = sqliteTable(
  "petitions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 付託された会期。継続審査の請願・陳情は、のちの会期のページに結果が載るが、会期は変えない。
    sessionId: integer("session_id")
      .notNull()
      .references(() => assemblySessions.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: PETITION_KINDS }).notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    // 管理者が件名を手で直したか（私人の名前を「（個人名を省略）」に置き換えたときなど）。
    // 直した件名は、取り込みで上書きせず、変更の候補にもしない。
    titleSetManually: integer("title_set_manually", { mode: "boolean" })
      .notNull()
      .default(false),
    // 付託された委員会。県議会の一覧のページに載っていないので、管理者が入れる。
    committeeName: text("committee_name"),
    // 審査の結果。まだなければ空（審査中）。
    result: text("result", { enum: PETITION_RESULTS }),
    // 結果が決まった日（取下げは、許可された日）。ページに書かれていなければ空。
    decidedOn: text("decided_on"),
    // 県議会サイトの、この請願・陳情が載っているページ。
    sourceUrl: text("source_url").notNull(),
    publishStatus: text("publish_status", { enum: PETITION_PUBLISH_STATUSES })
      .notNull()
      .default("draft"),
    createdAt: text("created_at").notNull().default(NOW),
    updatedAt: text("updated_at").notNull().default(NOW),
  },
  (table) => [
    uniqueIndex("petitions_session_kind_number_unique").on(
      table.sessionId,
      table.kind,
      table.number
    ),
    check("petitions_kind_check", isOneOf(table.kind, PETITION_KINDS)),
    check("petitions_number_check", sql`${table.number} >= 1`),
    check("petitions_title_check", sql`length(trim(${table.title})) > 0`),
    check(
      "petitions_committee_name_check",
      sql`${table.committeeName} is null or length(trim(${table.committeeName})) > 0`
    ),
    check("petitions_result_check", isOneOf(table.result, PETITION_RESULTS)),
    check("petitions_decided_on_check", isIsoDateOrNull(table.decidedOn)),
    // 結果のない（審査中の）ものに、決まった日はない。
    check(
      "petitions_decided_on_result_check",
      sql`${table.decidedOn} is null or ${table.result} is not null`
    ),
    check(
      "petitions_publish_status_check",
      isOneOf(table.publishStatus, PETITION_PUBLISH_STATUSES)
    ),
  ]
);

/**
 * 公開済みの請願・陳情について、県議会サイトの内容が DB と違うときに残す「変更の候補」。
 * 議案の変更の候補（bill_change_candidates）と同じ決まりで、公開済みのものは取り込みで
 * 書き換えず、管理者が反映する・しないを選ぶ。changes は、どの列が何から何に変わるかの配列。
 */
export const petitionChangeCandidates = sqliteTable(
  "petition_change_candidates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    petitionId: integer("petition_id")
      .notNull()
      .references(() => petitions.id, { onDelete: "cascade" }),
    changes: text("changes", { mode: "json" })
      .notNull()
      .$type<PetitionFieldChange[]>(),
    // 違いを見つけたページ。
    sourceUrl: text("source_url").notNull(),
    status: text("status", { enum: PETITION_CHANGE_CANDIDATE_STATUSES })
      .notNull()
      .default("pending"),
    detectedAt: text("detected_at").notNull().default(NOW),
    resolvedAt: text("resolved_at"),
  },
  (table) => [
    index("petition_change_candidates_petition_id_idx").on(table.petitionId),
    // 判断待ちの候補は、1つの請願・陳情に1つまで。
    uniqueIndex("petition_change_candidates_pending_unique")
      .on(table.petitionId)
      .where(sql`${table.status} = 'pending'`),
    check(
      "petition_change_candidates_status_check",
      isOneOf(table.status, PETITION_CHANGE_CANDIDATE_STATUSES)
    ),
    check(
      "petition_change_candidates_changes_check",
      sql`json_valid(${table.changes}) and json_type(${table.changes}) = 'array' and json_array_length(${table.changes}) > 0`
    ),
    check(
      "petition_change_candidates_resolved_at_check",
      sql`(${table.status} = 'pending') = (${table.resolvedAt} is null)`
    ),
  ]
);
