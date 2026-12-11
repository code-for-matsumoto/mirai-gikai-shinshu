-- void:allow-destructive
-- 会期の議案の解説の下書きを AI にまとめて作らせる実行の3つのテーブル（まとめての実行・貼った資料の本文・対象の議案）を足す。
-- ai_draft_runs に batch_id の列を足す（空を許す列なので、ALTER TABLE で足す。行は書き換えない）。
--   drizzle が出した ALTER TABLE には ON DELETE がなかったので、スキーマのとおり ON DELETE set null を書き足した。
-- audit_logs を作り直す（CHECK 制約の操作と対象の値に、まとめての起動・止めたことを足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `ai_draft_batch_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`batch_id` integer NOT NULL,
	`bill_id` integer NOT NULL,
	`position` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`run_id` integer,
	`material_coverage` text,
	`note` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `ai_draft_batches`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`run_id`) REFERENCES `ai_draft_runs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ai_draft_batch_items_status_check" CHECK("ai_draft_batch_items"."status" in ('pending', 'running', 'succeeded', 'failed', 'skipped')),
	CONSTRAINT "ai_draft_batch_items_coverage_check" CHECK("ai_draft_batch_items"."material_coverage" is null or "ai_draft_batch_items"."material_coverage" in ('found', 'cited_not_found', 'none'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_draft_batch_items_bill_unique` ON `ai_draft_batch_items` (`batch_id`,`bill_id`);--> statement-breakpoint
CREATE INDEX `ai_draft_batch_items_batch_position_idx` ON `ai_draft_batch_items` (`batch_id`,`position`);--> statement-breakpoint
CREATE INDEX `ai_draft_batch_items_bill_id_idx` ON `ai_draft_batch_items` (`bill_id`);--> statement-breakpoint
CREATE TABLE `ai_draft_batch_source_texts` (
	`batch_id` integer PRIMARY KEY NOT NULL,
	`texts` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`batch_id`) REFERENCES `ai_draft_batches`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_draft_batch_source_texts_texts_check" CHECK(json_valid("ai_draft_batch_source_texts"."texts") and json_type("ai_draft_batch_source_texts"."texts") = 'array')
);
--> statement-breakpoint
CREATE TABLE `ai_draft_batches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`stop_reason` text,
	`model_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`sources` text NOT NULL,
	`source_text_length` integer NOT NULL,
	`target_count` integer NOT NULL,
	`succeeded_count` integer DEFAULT 0 NOT NULL,
	`failed_count` integer DEFAULT 0 NOT NULL,
	`skipped_count` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`cache_write_tokens` integer DEFAULT 0 NOT NULL,
	`reasoning_tokens` integer DEFAULT 0 NOT NULL,
	`estimated_cost_micro_usd` integer DEFAULT 0 NOT NULL,
	`cost_limit_micro_usd` integer NOT NULL,
	`stop_requested_at` text,
	`stop_requested_by_name` text,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`last_progress_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`finished_at` text,
	`error_message` text,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ai_draft_batches_status_check" CHECK("ai_draft_batches"."status" in ('running', 'succeeded', 'failed', 'stopped')),
	CONSTRAINT "ai_draft_batches_stop_reason_check" CHECK(("ai_draft_batches"."stop_reason" is null or "ai_draft_batches"."stop_reason" in ('requested', 'cost_limit')) and (("ai_draft_batches"."status" = 'stopped') = ("ai_draft_batches"."stop_reason" is not null))),
	CONSTRAINT "ai_draft_batches_finished_at_check" CHECK(("ai_draft_batches"."status" = 'running') = ("ai_draft_batches"."finished_at" is null)),
	CONSTRAINT "ai_draft_batches_error_check" CHECK(("ai_draft_batches"."status" = 'failed') = ("ai_draft_batches"."error_message" is not null)),
	CONSTRAINT "ai_draft_batches_stop_requested_check" CHECK(("ai_draft_batches"."stop_requested_at" is null) = ("ai_draft_batches"."stop_requested_by_name" is null)),
	CONSTRAINT "ai_draft_batches_sources_check" CHECK(json_valid("ai_draft_batches"."sources") and json_type("ai_draft_batches"."sources") = 'array' and json_array_length("ai_draft_batches"."sources") > 0),
	CONSTRAINT "ai_draft_batches_target_count_check" CHECK("ai_draft_batches"."target_count" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_draft_batches_instance_unique` ON `ai_draft_batches` (`workflow_instance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_draft_batches_running_unique` ON `ai_draft_batches` (`session_id`) WHERE "ai_draft_batches"."status" = 'running';--> statement-breakpoint
CREATE INDEX `ai_draft_batches_started_at_idx` ON `ai_draft_batches` (`started_at`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'ai_draft_batch_started', 'ai_draft_batch_stopped', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished', 'question_summary_published', 'question_summary_updated', 'question_summary_unpublished', 'question_summary_ai_started', 'question_summary_ai_imported')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget', 'question_summary', 'ai_draft_batch'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);--> statement-breakpoint
ALTER TABLE `ai_draft_runs` ADD `batch_id` integer REFERENCES ai_draft_batches(id) ON DELETE set null;--> statement-breakpoint
CREATE INDEX `ai_draft_runs_batch_id_idx` ON `ai_draft_runs` (`batch_id`);