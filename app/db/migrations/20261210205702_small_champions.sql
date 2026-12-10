-- void:allow-destructive
-- 発言通告（#23）の3つのテーブル（版・発言者・質問の項目）を足す。
-- fetch_records を作り直す（CHECK 制約のページの種類に question_notice を足すため）。12の列をすべて写す。
-- audit_logs を作り直す（CHECK 制約の操作と対象の値に、発言通告の版の公開・非公開・「公開しない」を足すため）。
-- 8つの列をすべて写す。どちらも新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `question_notice_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`content_hash` text NOT NULL,
	`source_url` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`last_confirmed_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`published_at` text,
	`ended_at` text,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "question_notice_snapshots_status_check" CHECK("question_notice_snapshots"."status" in ('draft', 'published', 'superseded', 'withdrawn', 'discarded')),
	CONSTRAINT "question_notice_snapshots_source_url_check" CHECK("question_notice_snapshots"."source_url" like 'https://%'),
	CONSTRAINT "question_notice_snapshots_published_at_check" CHECK(("question_notice_snapshots"."status" in ('published', 'superseded', 'withdrawn')) = ("question_notice_snapshots"."published_at" is not null)),
	CONSTRAINT "question_notice_snapshots_ended_at_check" CHECK(("question_notice_snapshots"."status" in ('superseded', 'withdrawn', 'discarded')) = ("question_notice_snapshots"."ended_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `question_notice_snapshots_single_draft` ON `question_notice_snapshots` (`session_id`) WHERE "question_notice_snapshots"."status" = 'draft';--> statement-breakpoint
CREATE UNIQUE INDEX `question_notice_snapshots_single_published` ON `question_notice_snapshots` (`session_id`) WHERE "question_notice_snapshots"."status" = 'published';--> statement-breakpoint
CREATE INDEX `question_notice_snapshots_session_status_idx` ON `question_notice_snapshots` (`session_id`,`status`);--> statement-breakpoint
CREATE TABLE `question_notice_topics` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`notice_id` integer NOT NULL,
	`title` text NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`notice_id`) REFERENCES `question_notices`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "question_notice_topics_title_check" CHECK(length(trim("question_notice_topics"."title")) > 0 and length("question_notice_topics"."title") <= 300)
);
--> statement-breakpoint
CREATE INDEX `question_notice_topics_notice_id_idx` ON `question_notice_topics` (`notice_id`);--> statement-breakpoint
CREATE TABLE `question_notices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`snapshot_id` integer NOT NULL,
	`kind` text NOT NULL,
	`speaking_on` text NOT NULL,
	`speaking_order` integer NOT NULL,
	`speaker_name` text NOT NULL,
	`speaker_kana` text NOT NULL,
	`speaker_key` text NOT NULL,
	`faction_label` text,
	`member_slug` text,
	`member_link` text NOT NULL,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `question_notice_snapshots`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "question_notices_kind_check" CHECK("question_notices"."kind" in ('representative', 'general')),
	CONSTRAINT "question_notices_speaking_on_check" CHECK(date("question_notices"."speaking_on") is "question_notices"."speaking_on"),
	CONSTRAINT "question_notices_speaking_order_check" CHECK("question_notices"."speaking_order" >= 1),
	CONSTRAINT "question_notices_speaker_name_check" CHECK(length(trim("question_notices"."speaker_name")) > 0),
	CONSTRAINT "question_notices_speaker_kana_check" CHECK(length(trim("question_notices"."speaker_kana")) > 0),
	CONSTRAINT "question_notices_member_link_check" CHECK("question_notices"."member_link" in ('roster', 'manual', 'unlinked', 'pending')),
	CONSTRAINT "question_notices_member_slug_check" CHECK(("question_notices"."member_link" in ('roster', 'manual')) = ("question_notices"."member_slug" is not null) and ("question_notices"."member_slug" is null or (length("question_notices"."member_slug") > 0 and "question_notices"."member_slug" not glob '*[^a-z0-9-]*')))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `question_notices_snapshot_kind_order_unique` ON `question_notices` (`snapshot_id`,`kind`,`speaking_order`);--> statement-breakpoint
CREATE INDEX `question_notices_member_slug_idx` ON `question_notices` (`member_slug`);--> statement-breakpoint
CREATE INDEX `question_notices_speaker_key_idx` ON `question_notices` (`speaker_key`);--> statement-breakpoint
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
	CONSTRAINT "fetch_records_page_kind_check" CHECK("__new_fetch_records"."page_kind" in ('session_list', 'session', 'schedule', 'bill_list', 'petition_list', 'question_notice', 'roster_index', 'faction_roster', 'district_roster', 'committee_roster')),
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
CREATE TABLE `__new_audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_user_id` text,
	`actor_name` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`target_label` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);