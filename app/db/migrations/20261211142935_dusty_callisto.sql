-- void:allow-destructive
-- AI インタビュー（#88）のテーブルを足す。bill_interviews（議案ごとの設定）・interview_responses（「送る」を押した回答。期間を決めずに保存する。2026-12-11 に運営者が決めた）・interview_requests（使った量の記録。本文は持たない）・interview_settings（サイト全体の受け付けの設定）。
-- audit_logs を作り直す（CHECK 制約の操作と対象の値に、AI インタビューの操作（interview_*）を足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `bill_interviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`status` text DEFAULT 'closed' NOT NULL,
	`goal` text DEFAULT '' NOT NULL,
	`pillars` text DEFAULT '[]' NOT NULL,
	`opened_at` text,
	`closed_at` text,
	`updated_by_name` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_interviews_status_check" CHECK("bill_interviews"."status" in ('closed', 'open')),
	CONSTRAINT "bill_interviews_goal_check" CHECK(length("bill_interviews"."goal") <= 1000),
	CONSTRAINT "bill_interviews_pillars_check" CHECK(json_valid("bill_interviews"."pillars") and json_type("bill_interviews"."pillars") = 'array' and json_array_length("bill_interviews"."pillars") <= 5),
	CONSTRAINT "bill_interviews_open_check" CHECK("bill_interviews"."status" <> 'open' or (length(trim("bill_interviews"."goal")) > 0 and json_array_length("bill_interviews"."pillars") >= 3 and "bill_interviews"."opened_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_interviews_bill_id_unique` ON `bill_interviews` (`bill_id`);--> statement-breakpoint
CREATE INDEX `bill_interviews_status_idx` ON `bill_interviews` (`status`);--> statement-breakpoint
CREATE TABLE `interview_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`interview_id` integer,
	`kind` text NOT NULL,
	`session_hash` text,
	`model_id` text,
	`outcome` text DEFAULT 'running' NOT NULL,
	`error_kind` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`finished_at` text,
	`duration_ms` integer,
	`input_tokens` integer,
	`output_tokens` integer,
	`cache_read_tokens` integer,
	`cache_write_tokens` integer,
	`reasoning_tokens` integer,
	`estimated_cost_micro_usd` integer,
	FOREIGN KEY (`interview_id`) REFERENCES `bill_interviews`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "interview_requests_kind_check" CHECK("interview_requests"."kind" in ('question', 'summary', 'submit', 'moderation', 'pillar_suggestion')),
	CONSTRAINT "interview_requests_outcome_check" CHECK("interview_requests"."outcome" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "interview_requests_session_hash_check" CHECK("interview_requests"."session_hash" is null or length("interview_requests"."session_hash") = 64),
	CONSTRAINT "interview_requests_error_kind_check" CHECK("interview_requests"."error_kind" is null or length("interview_requests"."error_kind") <= 100)
);
--> statement-breakpoint
CREATE INDEX `interview_requests_created_at_idx` ON `interview_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `interview_requests_session_created_at_idx` ON `interview_requests` (`session_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `interview_responses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`interview_id` integer NOT NULL,
	`transcript` text NOT NULL,
	`summary` text NOT NULL,
	`stance` text,
	`consent_version` text NOT NULL,
	`answer_count` integer NOT NULL,
	`submitted_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`ai_check_status` text DEFAULT 'pending' NOT NULL,
	`ai_flags` text DEFAULT '[]' NOT NULL,
	`ai_checked_at` text,
	`ai_check_error_kind` text,
	`review_status` text DEFAULT 'pending' NOT NULL,
	`reviewed_at` text,
	`reviewed_by_user_id` text,
	`reviewed_by_name` text,
	FOREIGN KEY (`interview_id`) REFERENCES `bill_interviews`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "interview_responses_stance_check" CHECK("interview_responses"."stance" in ('directly_affected', 'professional', 'resident', 'other')),
	CONSTRAINT "interview_responses_ai_check_status_check" CHECK("interview_responses"."ai_check_status" in ('pending', 'done', 'failed')),
	CONSTRAINT "interview_responses_review_status_check" CHECK("interview_responses"."review_status" in ('pending', 'included', 'excluded')),
	CONSTRAINT "interview_responses_transcript_check" CHECK(json_valid("interview_responses"."transcript") and json_type("interview_responses"."transcript") = 'array' and json_array_length("interview_responses"."transcript") between 10 and 16),
	CONSTRAINT "interview_responses_answer_count_check" CHECK("interview_responses"."answer_count" between 5 and 8),
	CONSTRAINT "interview_responses_summary_check" CHECK(length(trim("interview_responses"."summary")) > 0 and length("interview_responses"."summary") <= 1000),
	CONSTRAINT "interview_responses_consent_version_check" CHECK(length("interview_responses"."consent_version") between 1 and 20),
	CONSTRAINT "interview_responses_ai_flags_check" CHECK(json_valid("interview_responses"."ai_flags") and json_type("interview_responses"."ai_flags") = 'array'),
	CONSTRAINT "interview_responses_ai_check_error_kind_check" CHECK("interview_responses"."ai_check_error_kind" is null or length("interview_responses"."ai_check_error_kind") <= 100),
	CONSTRAINT "interview_responses_reviewed_check" CHECK(("interview_responses"."review_status" = 'pending') = ("interview_responses"."reviewed_at" is null))
);
--> statement-breakpoint
CREATE INDEX `interview_responses_interview_idx` ON `interview_responses` (`interview_id`,`review_status`,`submitted_at`);--> statement-breakpoint
CREATE INDEX `interview_responses_review_idx` ON `interview_responses` (`review_status`,`submitted_at`);--> statement-breakpoint
CREATE TABLE `interview_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`accepting` integer DEFAULT true NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_by_name` text,
	CONSTRAINT "interview_settings_single_row_check" CHECK("interview_settings"."id" = 1)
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'ai_draft_batch_started', 'ai_draft_batch_stopped', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished', 'question_summary_published', 'question_summary_updated', 'question_summary_unpublished', 'question_summary_ai_started', 'question_summary_ai_imported', 'chat_conversation_deleted', 'interview_opened', 'interview_closed', 'interview_response_included', 'interview_response_excluded', 'interview_response_deleted', 'interview_intake_stopped', 'interview_intake_resumed')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget', 'question_summary', 'ai_draft_batch', 'interview', 'interview_response', 'interview_intake'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);