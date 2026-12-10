-- void:allow-destructive
-- audit_logs を作り直す（操作の CHECK 制約に petition_published・petition_unpublished を、
-- 対象の種類の CHECK 制約に petition を足すため）。
-- 行は新しいテーブルに写してから、古いテーブルを消す。列（8列）と索引はそのままで、データは失わない。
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);