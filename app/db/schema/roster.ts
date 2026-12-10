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
  COMMITTEE_KINDS,
  COMMITTEE_ROLES,
  FACTION_KINDS,
  ROSTER_SNAPSHOT_STATUSES,
} from "#src/features/roster/shared/types/roster-values.ts";
import { isIsoDateOrNull, isOneOf } from "./sql-checks.ts";

const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))`;

/**
 * 名簿（会派・議員・委員会）は「版」で持つ。県議会サイトの名簿が変わるたびに、
 * 取り込みが下書きの版を1つ作り、管理者が確かめて公開する。公開した版は書き換えず、
 * 次の版を公開しても消さない（いつ時点の名簿か、会派の所属の移り変わりを示すため）。
 *
 * 載せるのは、県議会サイトが公開している公人としての情報だけ
 * （氏名・ふりがな・選挙区・会派・委員会の所属と役職）。顔写真・連絡先・住所・
 * 電話番号・メールアドレス・生年月日・経歴・個人のサイトへのリンクは持たない。
 */
export const rosterSnapshots = sqliteTable(
  "roster_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    status: text("status", { enum: ROSTER_SNAPSHOT_STATUSES })
      .notNull()
      .default("draft"),
    // 名簿の中身（更新日を除く）の SHA-256。同じ内容の版を作り直さないために使う。
    contentHash: text("content_hash").notNull(),
    // 党派別議員名簿の「令和8年8月12日現在」。会派の人数と所属の時点。
    factionAsOf: text("faction_as_of").notNull(),
    // 選挙区別・委員会別議員名簿のページの「更新日」。
    districtUpdatedOn: text("district_updated_on"),
    committeeUpdatedOn: text("committee_updated_on"),
    // 議員の任期。
    termStartOn: text("term_start_on"),
    termEndOn: text("term_end_on"),
    // 読んだ名簿のページ（出典）。
    factionSourceUrl: text("faction_source_url").notNull(),
    districtSourceUrl: text("district_source_url").notNull(),
    committeeSourceUrl: text("committee_source_url").notNull(),
    // 名簿どうしの食い違いなど、管理者に確かめてほしいこと（文の配列）。
    warnings: text("warnings", { mode: "json" })
      .notNull()
      .$type<string[]>()
      .default(sql`'[]'`),
    createdAt: text("created_at").notNull().default(NOW),
    // 取り込みで、県議会サイトの名簿がこの版と同じだと最後に確かめた日時。
    lastConfirmedAt: text("last_confirmed_at").notNull().default(NOW),
    publishedAt: text("published_at"),
    discardedAt: text("discarded_at"),
  },
  (table) => [
    // 下書きは同時に1つまで（新しい下書きを作るときは、前の下書きを消す）。
    uniqueIndex("roster_snapshots_single_draft")
      .on(table.status)
      .where(sql`${table.status} = 'draft'`),
    index("roster_snapshots_status_published_at_idx").on(
      table.status,
      table.publishedAt
    ),
    check(
      "roster_snapshots_status_check",
      isOneOf(table.status, ROSTER_SNAPSHOT_STATUSES)
    ),
    check(
      "roster_snapshots_faction_as_of_check",
      sql`${table.factionAsOf} is not null and date(${table.factionAsOf}) is ${table.factionAsOf}`
    ),
    check(
      "roster_snapshots_district_updated_on_check",
      isIsoDateOrNull(table.districtUpdatedOn)
    ),
    check(
      "roster_snapshots_committee_updated_on_check",
      isIsoDateOrNull(table.committeeUpdatedOn)
    ),
    check(
      "roster_snapshots_term_start_on_check",
      isIsoDateOrNull(table.termStartOn)
    ),
    check(
      "roster_snapshots_term_end_on_check",
      isIsoDateOrNull(table.termEndOn)
    ),
    check(
      "roster_snapshots_published_at_check",
      sql`(${table.status} = 'published') = (${table.publishedAt} is not null)`
    ),
    check(
      "roster_snapshots_discarded_at_check",
      sql`(${table.status} = 'discarded') = (${table.discardedAt} is not null)`
    ),
    check(
      "roster_snapshots_warnings_check",
      sql`json_valid(${table.warnings}) and json_type(${table.warnings}) = 'array'`
    ),
  ]
);

/** 版ごとの会派（無所属の議員の欄も1つの行にする）。 */
export const rosterFactions = sqliteTable(
  "roster_factions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => rosterSnapshots.id, { onDelete: "cascade" }),
    // 正式名（自由民主党県議団）。
    name: text("name").notNull(),
    // 略称（自民党）。選挙区別議員名簿の注記から読む。
    shortName: text("short_name"),
    kind: text("kind", { enum: FACTION_KINDS }).notNull(),
    // 党派別議員名簿の見出しの人数（時点は版の faction_as_of）。
    listedCount: integer("listed_count").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("roster_factions_snapshot_name_unique").on(
      table.snapshotId,
      table.name
    ),
    check("roster_factions_kind_check", isOneOf(table.kind, FACTION_KINDS)),
    check("roster_factions_name_check", sql`length(trim(${table.name})) > 0`),
    check("roster_factions_listed_count_check", sql`${table.listedCount} >= 0`),
  ]
);

/** 版ごとの選挙区。slug は県議会サイトの名簿の目次のアンカー（naganosi）。 */
export const rosterDistricts = sqliteTable(
  "roster_districts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => rosterSnapshots.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    // 定数。
    seats: integer("seats").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("roster_districts_snapshot_slug_unique").on(
      table.snapshotId,
      table.slug
    ),
    uniqueIndex("roster_districts_snapshot_name_unique").on(
      table.snapshotId,
      table.name
    ),
    check(
      "roster_districts_slug_check",
      sql`length(${table.slug}) > 0 and ${table.slug} not glob '*[^a-z0-9-]*'`
    ),
    check("roster_districts_name_check", sql`length(trim(${table.name})) > 0`),
    check("roster_districts_seats_check", sql`${table.seats} >= 1`),
  ]
);

/**
 * 版ごとの議員。identity_key（氏名とふりがな）で、版をまたいで同じ人を見分ける。
 * slug は公開ページの URL（/members/aoki-takashi）。同じ人には、前の版と同じ slug を使う。
 */
export const rosterMembers = sqliteTable(
  "roster_members",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => rosterSnapshots.id, { onDelete: "cascade" }),
    identityKey: text("identity_key").notNull(),
    slug: text("slug").notNull(),
    familyName: text("family_name").notNull(),
    // 姓と名を分けられない名前（グレート無茶）は空。
    givenName: text("given_name"),
    familyNameKana: text("family_name_kana").notNull(),
    givenNameKana: text("given_name_kana"),
    districtId: integer("district_id")
      .notNull()
      .references(() => rosterDistricts.id, { onDelete: "cascade" }),
    // 党派別議員名簿で見つからなかったときは空（版の warnings に残す）。
    factionId: integer("faction_id").references(() => rosterFactions.id, {
      onDelete: "cascade",
    }),
    // 会派の中の役職（団長など）。
    factionRole: text("faction_role"),
    // 県議会サイトの、その議員の紹介のページ（出典）。
    profileUrl: text("profile_url"),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("roster_members_snapshot_slug_unique").on(
      table.snapshotId,
      table.slug
    ),
    uniqueIndex("roster_members_snapshot_identity_unique").on(
      table.snapshotId,
      table.identityKey
    ),
    index("roster_members_slug_idx").on(table.slug),
    check(
      "roster_members_slug_check",
      sql`length(${table.slug}) > 0 and ${table.slug} not glob '*[^a-z0-9-]*'`
    ),
    check(
      "roster_members_family_name_check",
      sql`length(trim(${table.familyName})) > 0`
    ),
    check(
      "roster_members_profile_url_check",
      sql`${table.profileUrl} is null or ${table.profileUrl} like 'https://%'`
    ),
  ]
);

/** 版ごとの委員会（常任委員会・議会運営委員会・特別委員会）。 */
export const rosterCommittees = sqliteTable(
  "roster_committees",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    snapshotId: integer("snapshot_id")
      .notNull()
      .references(() => rosterSnapshots.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: COMMITTEE_KINDS }).notNull(),
    seats: integer("seats").notNull(),
    vacancies: integer("vacancies").notNull().default(0),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("roster_committees_snapshot_name_unique").on(
      table.snapshotId,
      table.name
    ),
    check("roster_committees_kind_check", isOneOf(table.kind, COMMITTEE_KINDS)),
    check("roster_committees_name_check", sql`length(trim(${table.name})) > 0`),
    check("roster_committees_seats_check", sql`${table.seats} >= 1`),
    check("roster_committees_vacancies_check", sql`${table.vacancies} >= 0`),
  ]
);

/** 委員会の委員と役職。 */
export const rosterCommitteeMembers = sqliteTable(
  "roster_committee_members",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    committeeId: integer("committee_id")
      .notNull()
      .references(() => rosterCommittees.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => rosterMembers.id, { onDelete: "cascade" }),
    role: text("role", { enum: COMMITTEE_ROLES }).notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("roster_committee_members_unique").on(
      table.committeeId,
      table.memberId
    ),
    index("roster_committee_members_member_idx").on(table.memberId),
    check(
      "roster_committee_members_role_check",
      isOneOf(table.role, COMMITTEE_ROLES)
    ),
  ]
);
