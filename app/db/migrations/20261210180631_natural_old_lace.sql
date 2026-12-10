-- void:allow-destructive
-- fetch_records と assembly_site_import_runs を作り直す（CHECK 制約の値を足すため）。
-- 行は新しいテーブルに写してから、古いテーブルを消す。データは失わない。
CREATE TABLE `roster_committee_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`committee_id` integer NOT NULL,
	`member_id` integer NOT NULL,
	`role` text NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`committee_id`) REFERENCES `roster_committees`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `roster_members`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "roster_committee_members_role_check" CHECK("roster_committee_members"."role" in ('chair', 'vice_chair', 'member'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_committee_members_unique` ON `roster_committee_members` (`committee_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `roster_committee_members_member_idx` ON `roster_committee_members` (`member_id`);--> statement-breakpoint
CREATE TABLE `roster_committees` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`seats` integer NOT NULL,
	`vacancies` integer DEFAULT 0 NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `roster_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "roster_committees_kind_check" CHECK("roster_committees"."kind" in ('standing', 'steering', 'special')),
	CONSTRAINT "roster_committees_name_check" CHECK(length(trim("roster_committees"."name")) > 0),
	CONSTRAINT "roster_committees_seats_check" CHECK("roster_committees"."seats" >= 1),
	CONSTRAINT "roster_committees_vacancies_check" CHECK("roster_committees"."vacancies" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_committees_snapshot_name_unique` ON `roster_committees` (`snapshot_id`,`name`);--> statement-breakpoint
CREATE TABLE `roster_districts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`seats` integer NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `roster_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "roster_districts_slug_check" CHECK(length("roster_districts"."slug") > 0 and "roster_districts"."slug" not glob '*[^a-z0-9-]*'),
	CONSTRAINT "roster_districts_name_check" CHECK(length(trim("roster_districts"."name")) > 0),
	CONSTRAINT "roster_districts_seats_check" CHECK("roster_districts"."seats" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_districts_snapshot_slug_unique` ON `roster_districts` (`snapshot_id`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `roster_districts_snapshot_name_unique` ON `roster_districts` (`snapshot_id`,`name`);--> statement-breakpoint
CREATE TABLE `roster_factions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`name` text NOT NULL,
	`short_name` text,
	`kind` text NOT NULL,
	`listed_count` integer NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `roster_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "roster_factions_kind_check" CHECK("roster_factions"."kind" in ('faction', 'independent')),
	CONSTRAINT "roster_factions_name_check" CHECK(length(trim("roster_factions"."name")) > 0),
	CONSTRAINT "roster_factions_listed_count_check" CHECK("roster_factions"."listed_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_factions_snapshot_name_unique` ON `roster_factions` (`snapshot_id`,`name`);--> statement-breakpoint
CREATE TABLE `roster_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`identity_key` text NOT NULL,
	`slug` text NOT NULL,
	`family_name` text NOT NULL,
	`given_name` text,
	`family_name_kana` text NOT NULL,
	`given_name_kana` text,
	`district_id` integer NOT NULL,
	`faction_id` integer,
	`faction_role` text,
	`profile_url` text,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `roster_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`district_id`) REFERENCES `roster_districts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`faction_id`) REFERENCES `roster_factions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "roster_members_slug_check" CHECK(length("roster_members"."slug") > 0 and "roster_members"."slug" not glob '*[^a-z0-9-]*'),
	CONSTRAINT "roster_members_family_name_check" CHECK(length(trim("roster_members"."family_name")) > 0),
	CONSTRAINT "roster_members_profile_url_check" CHECK("roster_members"."profile_url" is null or "roster_members"."profile_url" like 'https://%')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_members_snapshot_slug_unique` ON `roster_members` (`snapshot_id`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `roster_members_snapshot_identity_unique` ON `roster_members` (`snapshot_id`,`identity_key`);--> statement-breakpoint
CREATE INDEX `roster_members_slug_idx` ON `roster_members` (`slug`);--> statement-breakpoint
CREATE TABLE `roster_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`content_hash` text NOT NULL,
	`faction_as_of` text NOT NULL,
	`district_updated_on` text,
	`committee_updated_on` text,
	`term_start_on` text,
	`term_end_on` text,
	`faction_source_url` text NOT NULL,
	`district_source_url` text NOT NULL,
	`committee_source_url` text NOT NULL,
	`warnings` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`last_confirmed_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`published_at` text,
	`discarded_at` text,
	CONSTRAINT "roster_snapshots_status_check" CHECK("roster_snapshots"."status" in ('draft', 'published', 'discarded')),
	CONSTRAINT "roster_snapshots_faction_as_of_check" CHECK("roster_snapshots"."faction_as_of" is not null and date("roster_snapshots"."faction_as_of") is "roster_snapshots"."faction_as_of"),
	CONSTRAINT "roster_snapshots_district_updated_on_check" CHECK("roster_snapshots"."district_updated_on" is null or date("roster_snapshots"."district_updated_on") is "roster_snapshots"."district_updated_on"),
	CONSTRAINT "roster_snapshots_committee_updated_on_check" CHECK("roster_snapshots"."committee_updated_on" is null or date("roster_snapshots"."committee_updated_on") is "roster_snapshots"."committee_updated_on"),
	CONSTRAINT "roster_snapshots_term_start_on_check" CHECK("roster_snapshots"."term_start_on" is null or date("roster_snapshots"."term_start_on") is "roster_snapshots"."term_start_on"),
	CONSTRAINT "roster_snapshots_term_end_on_check" CHECK("roster_snapshots"."term_end_on" is null or date("roster_snapshots"."term_end_on") is "roster_snapshots"."term_end_on"),
	CONSTRAINT "roster_snapshots_published_at_check" CHECK(("roster_snapshots"."status" = 'published') = ("roster_snapshots"."published_at" is not null)),
	CONSTRAINT "roster_snapshots_discarded_at_check" CHECK(("roster_snapshots"."status" = 'discarded') = ("roster_snapshots"."discarded_at" is not null)),
	CONSTRAINT "roster_snapshots_warnings_check" CHECK(json_valid("roster_snapshots"."warnings") and json_type("roster_snapshots"."warnings") = 'array')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roster_snapshots_single_draft` ON `roster_snapshots` (`status`) WHERE "roster_snapshots"."status" = 'draft';--> statement-breakpoint
CREATE INDEX `roster_snapshots_status_published_at_idx` ON `roster_snapshots` (`status`,`published_at`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_fetch_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`page_kind` text NOT NULL,
	`session_id` integer,
	`fetched_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`http_status` integer,
	`content_hash` text,
	`changed` integer,
	`outcome` text NOT NULL,
	`error_kind` text,
	`error_message` text,
	`summary` text,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "fetch_records_page_kind_check" CHECK("__new_fetch_records"."page_kind" in ('session_list', 'session', 'schedule', 'bill_list', 'roster_index', 'faction_roster', 'district_roster', 'committee_roster')),
	CONSTRAINT "fetch_records_outcome_check" CHECK("__new_fetch_records"."outcome" in ('succeeded', 'unreadable', 'fetch_failed', 'import_failed')),
	CONSTRAINT "fetch_records_changed_check" CHECK("__new_fetch_records"."changed" is null or "__new_fetch_records"."changed" in (0, 1)),
	CONSTRAINT "fetch_records_error_check" CHECK(("__new_fetch_records"."outcome" = 'succeeded') = ("__new_fetch_records"."error_kind" is null)),
	CONSTRAINT "fetch_records_summary_check" CHECK("__new_fetch_records"."summary" is null or json_valid("__new_fetch_records"."summary"))
);
--> statement-breakpoint
INSERT INTO `__new_fetch_records`("id", "url", "page_kind", "session_id", "fetched_at", "http_status", "content_hash", "changed", "outcome", "error_kind", "error_message", "summary") SELECT "id", "url", "page_kind", "session_id", "fetched_at", "http_status", "content_hash", "changed", "outcome", "error_kind", "error_message", "summary" FROM `fetch_records`;--> statement-breakpoint
DROP TABLE `fetch_records`;--> statement-breakpoint
ALTER TABLE `__new_fetch_records` RENAME TO `fetch_records`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `fetch_records_url_fetched_at_idx` ON `fetch_records` (`url`,`fetched_at`);--> statement-breakpoint
ALTER TABLE `assembly_site_import_runs` ADD `target` text DEFAULT 'bills' NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_assembly_site_import_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`trigger` text NOT NULL,
	`target` text DEFAULT 'bills' NOT NULL,
	`terms` text,
	`status` text DEFAULT 'running' NOT NULL,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`finished_at` text,
	`result` text,
	`error_message` text,
	CONSTRAINT "assembly_site_import_runs_trigger_check" CHECK("__new_assembly_site_import_runs"."trigger" in ('cron', 'admin')),
	CONSTRAINT "assembly_site_import_runs_target_check" CHECK("__new_assembly_site_import_runs"."target" in ('bills', 'roster')),
	CONSTRAINT "assembly_site_import_runs_status_check" CHECK("__new_assembly_site_import_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "assembly_site_import_runs_finished_at_check" CHECK(("__new_assembly_site_import_runs"."status" = 'running') = ("__new_assembly_site_import_runs"."finished_at" is null)),
	CONSTRAINT "assembly_site_import_runs_terms_check" CHECK("__new_assembly_site_import_runs"."terms" is null or (json_valid("__new_assembly_site_import_runs"."terms") and json_type("__new_assembly_site_import_runs"."terms") = 'array')),
	CONSTRAINT "assembly_site_import_runs_result_check" CHECK("__new_assembly_site_import_runs"."result" is null or json_valid("__new_assembly_site_import_runs"."result"))
);
--> statement-breakpoint
INSERT INTO `__new_assembly_site_import_runs`("id", "workflow_instance_id", "trigger", "target", "terms", "status", "started_at", "finished_at", "result", "error_message") SELECT "id", "workflow_instance_id", "trigger", "target", "terms", "status", "started_at", "finished_at", "result", "error_message" FROM `assembly_site_import_runs`;--> statement-breakpoint
DROP TABLE `assembly_site_import_runs`;--> statement-breakpoint
ALTER TABLE `__new_assembly_site_import_runs` RENAME TO `assembly_site_import_runs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `assembly_site_import_runs_instance_unique` ON `assembly_site_import_runs` (`workflow_instance_id`);--> statement-breakpoint
CREATE INDEX `assembly_site_import_runs_started_at_idx` ON `assembly_site_import_runs` (`started_at`);