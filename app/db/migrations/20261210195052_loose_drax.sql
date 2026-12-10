-- void:allow-destructive
-- 誤りの報告のテーブル（error_reports）を作る。
-- あわせて audit_logs を作り直す（操作と対象の種類の CHECK 制約に、誤りの報告の値を足すため。請願・陳情の値も含めてすべて残す）。
-- 8つの列のすべての行を新しいテーブルに写してから、古いテーブルを消し、索引を作り直す。データは失わない。
CREATE TABLE `error_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`page_path` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`resolved_at` text,
	`resolved_by_user_id` text,
	`resolved_by_name` text,
	`admin_note` text,
	CONSTRAINT "error_reports_status_check" CHECK("error_reports"."status" in ('open', 'resolved')),
	CONSTRAINT "error_reports_page_path_check" CHECK(substr("error_reports"."page_path", 1, 1) = '/' and substr("error_reports"."page_path", 1, 2) <> '//' and length("error_reports"."page_path") <= 300),
	CONSTRAINT "error_reports_body_check" CHECK(length(trim("error_reports"."body")) > 0 and length("error_reports"."body") <= 2000),
	CONSTRAINT "error_reports_admin_note_check" CHECK("error_reports"."admin_note" is null or length("error_reports"."admin_note") <= 1000),
	CONSTRAINT "error_reports_resolved_check" CHECK(("error_reports"."status" = 'open') = ("error_reports"."resolved_at" is null))
);
--> statement-breakpoint
CREATE INDEX `error_reports_status_created_at_idx` ON `error_reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `error_reports_created_at_idx` ON `error_reports` (`created_at`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);