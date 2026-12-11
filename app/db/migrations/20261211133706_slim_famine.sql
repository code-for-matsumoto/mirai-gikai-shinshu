-- void:allow-destructive
-- AI チャット（#36）の質問1回ごとの記録のテーブル（chat_requests）を足す。質問と答えの本文を持つ（2026-12-11 に運営者が決めた）。
-- audit_logs を作り直す（CHECK 制約の操作の値に、AI チャットの会話を消したこと（chat_conversation_deleted）を足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `chat_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer,
	`conversation_id` text NOT NULL,
	`session_hash` text,
	`question` text NOT NULL,
	`answer` text,
	`cited_sources` text,
	`model_id` text NOT NULL,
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
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chat_requests_outcome_check" CHECK("chat_requests"."outcome" in ('running', 'refused', 'answered', 'truncated', 'aborted', 'failed')),
	CONSTRAINT "chat_requests_session_hash_check" CHECK("chat_requests"."session_hash" is null or length("chat_requests"."session_hash") = 64),
	CONSTRAINT "chat_requests_conversation_id_check" CHECK(length("chat_requests"."conversation_id") = 36),
	CONSTRAINT "chat_requests_question_check" CHECK(length("chat_requests"."question") between 1 and 500),
	CONSTRAINT "chat_requests_answer_check" CHECK("chat_requests"."answer" is null or length("chat_requests"."answer") <= 4000),
	CONSTRAINT "chat_requests_error_kind_check" CHECK("chat_requests"."error_kind" is null or length("chat_requests"."error_kind") <= 100)
);
--> statement-breakpoint
CREATE INDEX `chat_requests_created_at_idx` ON `chat_requests` (`created_at`);--> statement-breakpoint
CREATE INDEX `chat_requests_conversation_idx` ON `chat_requests` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `chat_requests_bill_created_at_idx` ON `chat_requests` (`bill_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `chat_requests_session_created_at_idx` ON `chat_requests` (`session_hash`,`created_at`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'ai_draft_batch_started', 'ai_draft_batch_stopped', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished', 'question_summary_published', 'question_summary_updated', 'question_summary_unpublished', 'question_summary_ai_started', 'question_summary_ai_imported', 'chat_conversation_deleted')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget', 'question_summary', 'ai_draft_batch'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);