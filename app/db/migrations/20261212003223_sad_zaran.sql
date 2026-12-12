-- void:allow-destructive
-- AI インタビューの集計レポート（#89）のテーブルを足す。interview_reports（インタビューに1つ。書きかけの版と公開した版。公開した版は、材料にした回答が5件以上）・interview_report_runs（AI に作らせた実行の記録。回答の本文は持たない）。
-- audit_logs を作り直す（CHECK 制約の操作の値に、レポートの操作（interview_report_*）を足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `interview_report_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`interview_id` integer NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`model_id` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`response_ids` text NOT NULL,
	`response_count` integer NOT NULL,
	`material_length` integer NOT NULL,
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
	FOREIGN KEY (`interview_id`) REFERENCES `bill_interviews`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "interview_report_runs_status_check" CHECK("interview_report_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "interview_report_runs_finished_at_check" CHECK(("interview_report_runs"."status" = 'running') = ("interview_report_runs"."finished_at" is null)),
	CONSTRAINT "interview_report_runs_error_check" CHECK(("interview_report_runs"."status" = 'failed') = ("interview_report_runs"."error_message" is not null)),
	CONSTRAINT "interview_report_runs_response_ids_check" CHECK(json_valid("interview_report_runs"."response_ids") and json_type("interview_report_runs"."response_ids") = 'array')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `interview_report_runs_instance_unique` ON `interview_report_runs` (`workflow_instance_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `interview_report_runs_running_unique` ON `interview_report_runs` (`interview_id`) WHERE "interview_report_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX `interview_report_runs_interview_started_at_idx` ON `interview_report_runs` (`interview_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `interview_report_runs_started_at_idx` ON `interview_report_runs` (`started_at`);--> statement-breakpoint
CREATE TABLE `interview_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`interview_id` integer NOT NULL,
	`content` text NOT NULL,
	`stats` text NOT NULL,
	`material_response_ids` text NOT NULL,
	`generated_at` text NOT NULL,
	`model_id` text NOT NULL,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`published_content` text,
	`published_stats` text,
	`published_at` text,
	`first_published_at` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`edited_by_name` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`interview_id`) REFERENCES `bill_interviews`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "interview_reports_publish_status_check" CHECK("interview_reports"."publish_status" in ('draft', 'published')),
	CONSTRAINT "interview_reports_content_check" CHECK(json_valid("interview_reports"."content") and json_type("interview_reports"."content") = 'object'),
	CONSTRAINT "interview_reports_stats_check" CHECK(json_valid("interview_reports"."stats") and json_type("interview_reports"."stats") = 'object' and json_extract("interview_reports"."stats", '$.responseCount') > 0),
	CONSTRAINT "interview_reports_material_check" CHECK(json_valid("interview_reports"."material_response_ids") and json_type("interview_reports"."material_response_ids") = 'array' and json_array_length("interview_reports"."material_response_ids") > 0),
	CONSTRAINT "interview_reports_published_version_check" CHECK(("interview_reports"."publish_status" = 'published') = ("interview_reports"."published_content" is not null and "interview_reports"."published_stats" is not null and "interview_reports"."published_at" is not null and "interview_reports"."first_published_at" is not null)),
	CONSTRAINT "interview_reports_published_content_check" CHECK("interview_reports"."published_content" is null or (json_valid("interview_reports"."published_content") and json_type("interview_reports"."published_content") = 'object')),
	CONSTRAINT "interview_reports_published_stats_check" CHECK("interview_reports"."published_stats" is null or (json_valid("interview_reports"."published_stats") and json_type("interview_reports"."published_stats") = 'object' and json_extract("interview_reports"."published_stats", '$.responseCount') >= 5))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `interview_reports_interview_unique` ON `interview_reports` (`interview_id`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'ai_draft_batch_started', 'ai_draft_batch_stopped', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished', 'question_summary_published', 'question_summary_updated', 'question_summary_unpublished', 'question_summary_ai_started', 'question_summary_ai_imported', 'chat_conversation_deleted', 'interview_opened', 'interview_closed', 'interview_response_included', 'interview_response_excluded', 'interview_response_deleted', 'interview_intake_stopped', 'interview_intake_resumed', 'interview_report_started', 'interview_report_published', 'interview_report_updated', 'interview_report_unpublished')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget', 'question_summary', 'ai_draft_batch', 'interview', 'interview_response', 'interview_intake'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);