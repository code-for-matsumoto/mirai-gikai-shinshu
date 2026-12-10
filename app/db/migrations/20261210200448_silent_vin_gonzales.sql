-- void:allow-destructive
-- AI の下書き（#34）の3つのテーブルを足す。
-- audit_logs を作り直す（CHECK 制約の操作の値に ai_draft_started・ai_draft_imported を足すため。
-- 請願・陳情、誤りの報告、注目の議案、テーマの値は、前のマイグレーションのまま残す）。
-- 8つの列をすべて新しいテーブルに写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `ai_draft_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`model_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`sources` text NOT NULL,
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
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_draft_runs_status_check" CHECK("ai_draft_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "ai_draft_runs_finished_at_check" CHECK(("ai_draft_runs"."status" = 'running') = ("ai_draft_runs"."finished_at" is null)),
	CONSTRAINT "ai_draft_runs_error_check" CHECK(("ai_draft_runs"."status" = 'failed') = ("ai_draft_runs"."error_message" is not null)),
	CONSTRAINT "ai_draft_runs_sources_check" CHECK(json_valid("ai_draft_runs"."sources") and json_type("ai_draft_runs"."sources") = 'array' and json_array_length("ai_draft_runs"."sources") > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_draft_runs_instance_unique` ON `ai_draft_runs` (`workflow_instance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_draft_runs_running_unique` ON `ai_draft_runs` (`bill_id`) WHERE "ai_draft_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX `ai_draft_runs_bill_started_at_idx` ON `ai_draft_runs` (`bill_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `ai_draft_runs_started_at_idx` ON `ai_draft_runs` (`started_at`);--> statement-breakpoint
CREATE TABLE `ai_draft_source_texts` (
	`run_id` integer PRIMARY KEY NOT NULL,
	`texts` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `ai_draft_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_draft_source_texts_texts_check" CHECK(json_valid("ai_draft_source_texts"."texts") and json_type("ai_draft_source_texts"."texts") = 'array')
);
--> statement-breakpoint
CREATE TABLE `ai_explanation_drafts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` integer NOT NULL,
	`bill_id` integer NOT NULL,
	`level` text NOT NULL,
	`headline` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`claims` text NOT NULL,
	`gaps` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`imported_at` text,
	`imported_by_name` text,
	FOREIGN KEY (`run_id`) REFERENCES `ai_draft_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_explanation_drafts_level_check" CHECK("ai_explanation_drafts"."level" in ('standard', 'detailed')),
	CONSTRAINT "ai_explanation_drafts_claims_check" CHECK(json_valid("ai_explanation_drafts"."claims") and json_type("ai_explanation_drafts"."claims") = 'array'),
	CONSTRAINT "ai_explanation_drafts_gaps_check" CHECK(json_valid("ai_explanation_drafts"."gaps") and json_type("ai_explanation_drafts"."gaps") = 'array'),
	CONSTRAINT "ai_explanation_drafts_imported_check" CHECK(("ai_explanation_drafts"."imported_at" is null) = ("ai_explanation_drafts"."imported_by_name" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_explanation_drafts_run_level_unique` ON `ai_explanation_drafts` (`run_id`,`level`);--> statement-breakpoint
CREATE INDEX `ai_explanation_drafts_bill_level_idx` ON `ai_explanation_drafts` (`bill_id`,`level`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);