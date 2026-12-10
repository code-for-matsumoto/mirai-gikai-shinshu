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
  QUESTION_KINDS,
  QUESTION_NOTICE_SNAPSHOT_STATUSES,
  SPEAKER_LINK_STATUSES,
} from "#src/features/question-notices/shared/types/question-notice-values.ts";
import { assemblySessions } from "./assembly-sessions.ts";
import { isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 発言通告（一般質問・代表質問で、だれが何を質問するか）は、会期ごとの「版」で持つ。
 * 県議会の発言通告のページは「12月3日17時現在」のような時点の一覧で、変わることがある。
 * 取り込みは、ページの内容が変わるたびに下書きの版を1つ作り、管理者が確かめて公開する。
 * 公開した版は書き換えない（名簿の版 roster_snapshots と同じ考え方）。
 *
 * 載せるのは、県議会のページにある事実だけ（日・種類・発言順位・氏名・ふりがな・会派の略称・
 * 質問の項目の見出し）。発言割当時間と、質問の要旨のような長い文は持たない。
 */
export const questionNoticeSnapshots = sqliteTable(
  "question_notice_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => assemblySessions.id, { onDelete: "restrict" }),
    status: text("status", { enum: QUESTION_NOTICE_SNAPSHOT_STATUSES })
      .notNull()
      .default("draft"),
    // 版の中身（発言者と質問の項目）の SHA-256。同じ内容の版を作り直さないために使う。
    contentHash: text("content_hash").notNull(),
    // 読んだ発言通告のページ（出典）。
    sourceUrl: text("source_url").notNull(),
    createdAt: text("created_at").notNull().default(NOW),
    // 取り込みで、県議会のページがこの版と同じだと最後に確かめた日時（公開ページの「最終確認日」）。
    lastConfirmedAt: text("last_confirmed_at").notNull().default(NOW),
    // 公開した日時。公開から外れた（superseded・withdrawn）あとも残す。
    publishedAt: text("published_at"),
    // 公開から外れた日時、または「公開しない」にした日時。
    endedAt: text("ended_at"),
  },
  (table) => [
    // 下書きは、会期ごとに1つまで（新しい下書きを作るときは、前の下書きを消す）。
    uniqueIndex("question_notice_snapshots_single_draft")
      .on(table.sessionId)
      .where(sql`${table.status} = 'draft'`),
    // 公開している版は、会期ごとに1つまで。
    uniqueIndex("question_notice_snapshots_single_published")
      .on(table.sessionId)
      .where(sql`${table.status} = 'published'`),
    index("question_notice_snapshots_session_status_idx").on(
      table.sessionId,
      table.status
    ),
    check(
      "question_notice_snapshots_status_check",
      isOneOf(table.status, QUESTION_NOTICE_SNAPSHOT_STATUSES)
    ),
    check(
      "question_notice_snapshots_source_url_check",
      sql`${table.sourceUrl} like 'https://%'`
    ),
    // 公開したことのある版（published・superseded・withdrawn）だけが、公開した日時を持つ。
    check(
      "question_notice_snapshots_published_at_check",
      sql`(${table.status} in ('published', 'superseded', 'withdrawn')) = (${table.publishedAt} is not null)`
    ),
    // 公開から外れた版と「公開しない」にした版だけが、終わった日時を持つ。
    check(
      "question_notice_snapshots_ended_at_check",
      sql`(${table.status} in ('superseded', 'withdrawn', 'discarded')) = (${table.endedAt} is not null)`
    ),
  ]
);

/**
 * 版ごとの、1人の発言者の通告（種類・発言順位で1行）。
 * 議員は、氏名とふりがなの組（speaker_key）で名簿の議員と結びつけ、議員のページの slug を持つ。
 * 名簿にない表記の氏名は、slug を空にして確認待ち（pending）で残し、管理者が決める。
 */
export const questionNotices = sqliteTable(
  "question_notices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => questionNoticeSnapshots.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: QUESTION_KINDS }).notNull(),
    // 質問する日（`YYYY-MM-DD`）。
    speakingOn: text("speaking_on").notNull(),
    // 発言順位（種類ごとに1から）。
    speakingOrder: integer("speaking_order").notNull(),
    // 県議会のページの氏名とふりがな（姓と名の間は半角の空白）。
    speakerName: text("speaker_name").notNull(),
    speakerKana: text("speaker_kana").notNull(),
    // 氏名とふりがなを正規化した鍵（名簿の議員の identity_key と同じ作り方）。
    speakerKey: text("speaker_key").notNull(),
    // 県議会のページの「所属党派」の略称（「改革信」）。
    factionLabel: text("faction_label"),
    // 結びつけた議員のページの slug（/members/<slug>）。名簿にない表記なら空。
    memberSlug: text("member_slug"),
    memberLink: text("member_link", { enum: SPEAKER_LINK_STATUSES }).notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("question_notices_snapshot_kind_order_unique").on(
      table.snapshotId,
      table.kind,
      table.speakingOrder
    ),
    index("question_notices_member_slug_idx").on(table.memberSlug),
    index("question_notices_speaker_key_idx").on(table.speakerKey),
    check("question_notices_kind_check", isOneOf(table.kind, QUESTION_KINDS)),
    check(
      "question_notices_speaking_on_check",
      sql`date(${table.speakingOn}) is ${table.speakingOn}`
    ),
    check(
      "question_notices_speaking_order_check",
      sql`${table.speakingOrder} >= 1`
    ),
    check(
      "question_notices_speaker_name_check",
      sql`length(trim(${table.speakerName})) > 0`
    ),
    check(
      "question_notices_speaker_kana_check",
      sql`length(trim(${table.speakerKana})) > 0`
    ),
    check(
      "question_notices_member_link_check",
      isOneOf(table.memberLink, SPEAKER_LINK_STATUSES)
    ),
    // 議員に結びつけたもの（roster・manual）だけが slug を持つ。
    check(
      "question_notices_member_slug_check",
      sql`(${table.memberLink} in ('roster', 'manual')) = (${table.memberSlug} is not null) and (${table.memberSlug} is null or (length(${table.memberSlug}) > 0 and ${table.memberSlug} not glob '*[^a-z0-9-]*'))`
    ),
  ]
);

/**
 * 発言者ごとの、質問の項目（県議会のページの見出しの文字）。
 * 行に id を持たせてあるので、あとでテーマや議案に結びつけるときは、
 * `question_topic_themes`（topic_id・theme_id）のような組の表を足せばよい（AGENTS.md）。
 */
export const questionNoticeTopics = sqliteTable(
  "question_notice_topics",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    noticeId: integer("notice_id")
      .notNull()
      .references(() => questionNotices.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    index("question_notice_topics_notice_id_idx").on(table.noticeId),
    check(
      "question_notice_topics_title_check",
      sql`length(trim(${table.title})) > 0 and length(${table.title}) <= 300`
    ),
  ]
);
