-- void:allow-destructive
-- 一般質問・代表質問の要約（#38）の4つのテーブル（要約・AI の実行の記録・実行の間だけ置く会議録の本文・AI の下書き）を足す。
-- audit_logs を作り直す（CHECK 制約の操作と対象の値に、質問の要約の公開・更新・非公開と AI の起動・取り込みを足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `ai_question_summary_drafts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` integer NOT NULL,
	`summary_id` integer NOT NULL,
	`items` text NOT NULL,
	`gaps` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`imported_at` text,
	`imported_by_name` text,
	FOREIGN KEY (`run_id`) REFERENCES `question_summary_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`summary_id`) REFERENCES `question_summaries`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_question_summary_drafts_items_check" CHECK(json_valid("ai_question_summary_drafts"."items") and json_type("ai_question_summary_drafts"."items") = 'array'),
	CONSTRAINT "ai_question_summary_drafts_gaps_check" CHECK(json_valid("ai_question_summary_drafts"."gaps") and json_type("ai_question_summary_drafts"."gaps") = 'array'),
	CONSTRAINT "ai_question_summary_drafts_imported_check" CHECK(("ai_question_summary_drafts"."imported_at" is null) = ("ai_question_summary_drafts"."imported_by_name" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_question_summary_drafts_run_unique` ON `ai_question_summary_drafts` (`run_id`);--> statement-breakpoint
CREATE INDEX `ai_question_summary_drafts_summary_idx` ON `ai_question_summary_drafts` (`summary_id`);--> statement-breakpoint
CREATE INDEX `ai_question_summary_drafts_created_at_idx` ON `ai_question_summary_drafts` (`created_at`);--> statement-breakpoint
CREATE TABLE `question_summaries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`kind` text NOT NULL,
	`speaker_key` text NOT NULL,
	`speaker_name` text NOT NULL,
	`items` text NOT NULL,
	`source` text,
	`origin` text NOT NULL,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`published_items` text,
	`published_source` text,
	`published_origin` text,
	`published_at` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "question_summaries_kind_check" CHECK("question_summaries"."kind" in ('representative', 'general')),
	CONSTRAINT "question_summaries_speaker_key_check" CHECK(length(trim("question_summaries"."speaker_key")) > 0),
	CONSTRAINT "question_summaries_items_check" CHECK(json_valid("question_summaries"."items") and json_type("question_summaries"."items") = 'array'),
	CONSTRAINT "question_summaries_source_check" CHECK("question_summaries"."source" is null or (json_valid("question_summaries"."source") and json_type("question_summaries"."source") = 'object')),
	CONSTRAINT "question_summaries_origin_check" CHECK("question_summaries"."origin" in ('human', 'ai_draft')),
	CONSTRAINT "question_summaries_publish_status_check" CHECK("question_summaries"."publish_status" in ('draft', 'published')),
	CONSTRAINT "question_summaries_published_origin_check" CHECK("question_summaries"."published_origin" in ('human', 'ai_draft')),
	CONSTRAINT "question_summaries_published_version_check" CHECK(("question_summaries"."publish_status" = 'published') = ("question_summaries"."published_items" is not null and "question_summaries"."published_source" is not null and "question_summaries"."published_origin" is not null and "question_summaries"."published_at" is not null)),
	CONSTRAINT "question_summaries_published_items_check" CHECK("question_summaries"."published_items" is null or (json_valid("question_summaries"."published_items") and json_type("question_summaries"."published_items") = 'array' and json_array_length("question_summaries"."published_items") > 0)),
	CONSTRAINT "question_summaries_published_source_check" CHECK("question_summaries"."published_source" is null or (json_valid("question_summaries"."published_source") and json_type("question_summaries"."published_source") = 'object'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `question_summaries_speaker_unique` ON `question_summaries` (`session_id`,`kind`,`speaker_key`);--> statement-breakpoint
CREATE INDEX `question_summaries_session_status_idx` ON `question_summaries` (`session_id`,`publish_status`);--> statement-breakpoint
CREATE TABLE `question_summary_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`summary_id` integer NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`model_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`source` text NOT NULL,
	`source_text_length` integer NOT NULL,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`finished_at` text,
	`duration_ms` integer,
	`input_tokens` integer,
	`output_tokens` integer,
	`cache_read_tokens` integer,
	`cache_write_tokens` integer,
	`reasoning_tokens` integer,
	`estimated_cost_micro_usd` integer,
	`error_message` text,
	FOREIGN KEY (`summary_id`) REFERENCES `question_summaries`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "question_summary_runs_status_check" CHECK("question_summary_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "question_summary_runs_finished_at_check" CHECK(("question_summary_runs"."status" = 'running') = ("question_summary_runs"."finished_at" is null)),
	CONSTRAINT "question_summary_runs_error_check" CHECK(("question_summary_runs"."status" = 'failed') = ("question_summary_runs"."error_message" is not null)),
	CONSTRAINT "question_summary_runs_source_check" CHECK(json_valid("question_summary_runs"."source") and json_type("question_summary_runs"."source") = 'object')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `question_summary_runs_instance_unique` ON `question_summary_runs` (`workflow_instance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `question_summary_runs_running_unique` ON `question_summary_runs` (`summary_id`) WHERE "question_summary_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX `question_summary_runs_summary_started_at_idx` ON `question_summary_runs` (`summary_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `question_summary_runs_started_at_idx` ON `question_summary_runs` (`started_at`);--> statement-breakpoint
CREATE TABLE `question_summary_source_texts` (
	`run_id` integer PRIMARY KEY NOT NULL,
	`text` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `question_summary_runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_audit_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor_user_id` text,
	`actor_name` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`target_label` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished', 'question_summary_published', 'question_summary_updated', 'question_summary_unpublished', 'question_summary_ai_started', 'question_summary_ai_imported')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget', 'question_summary'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);