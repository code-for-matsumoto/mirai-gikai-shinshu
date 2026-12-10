-- void:allow-destructive
-- 当初予算（#37）の5つのテーブル（予算・金額の行・主な事業・出典・関係する議案）を足す。
-- audit_logs を作り直す（CHECK 制約の操作と対象の値に、当初予算の公開・更新・非公開を足すため）。
-- 8つの列をすべて写す。新しいテーブルに行を写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `budget_bills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`budget_id` integer NOT NULL,
	`bill_id` integer NOT NULL,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budget_bills_unique` ON `budget_bills` (`budget_id`,`bill_id`);--> statement-breakpoint
CREATE INDEX `budget_bills_bill_id_idx` ON `budget_bills` (`bill_id`);--> statement-breakpoint
CREATE TABLE `budget_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`budget_id` integer NOT NULL,
	`section` text NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`amount_thousand_yen` integer NOT NULL,
	`previous_amount_thousand_yen` integer,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_lines_section_check" CHECK("budget_lines"."section" in ('expenditure', 'revenue')),
	CONSTRAINT "budget_lines_position_check" CHECK("budget_lines"."position" >= 0),
	CONSTRAINT "budget_lines_name_check" CHECK(length(trim("budget_lines"."name")) > 0 and length("budget_lines"."name") <= 40),
	CONSTRAINT "budget_lines_amount_check" CHECK("budget_lines"."amount_thousand_yen" between 0 and 100000000000),
	CONSTRAINT "budget_lines_previous_amount_check" CHECK("budget_lines"."previous_amount_thousand_yen" is null or "budget_lines"."previous_amount_thousand_yen" between 0 and 100000000000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budget_lines_position_unique` ON `budget_lines` (`budget_id`,`section`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `budget_lines_name_unique` ON `budget_lines` (`budget_id`,`section`,`name`);--> statement-breakpoint
CREATE TABLE `budget_projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`budget_id` integer NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`amount_thousand_yen` integer,
	`description` text NOT NULL,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_projects_kind_check" CHECK("budget_projects"."kind" in ('new', 'expanded', 'continuing')),
	CONSTRAINT "budget_projects_position_check" CHECK("budget_projects"."position" >= 0),
	CONSTRAINT "budget_projects_name_check" CHECK(length(trim("budget_projects"."name")) > 0 and length("budget_projects"."name") <= 80),
	CONSTRAINT "budget_projects_amount_check" CHECK("budget_projects"."amount_thousand_yen" is null or "budget_projects"."amount_thousand_yen" between 0 and 100000000000),
	CONSTRAINT "budget_projects_description_check" CHECK(length(trim("budget_projects"."description")) > 0 and length("budget_projects"."description") <= 120)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budget_projects_position_unique` ON `budget_projects` (`budget_id`,`position`);--> statement-breakpoint
CREATE TABLE `budget_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`budget_id` integer NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`checked_on` text NOT NULL,
	FOREIGN KEY (`budget_id`) REFERENCES `budgets`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_sources_position_check" CHECK("budget_sources"."position" >= 0),
	CONSTRAINT "budget_sources_title_check" CHECK(length(trim("budget_sources"."title")) > 0 and length("budget_sources"."title") <= 120),
	CONSTRAINT "budget_sources_url_check" CHECK("budget_sources"."url" like 'https://%' and length("budget_sources"."url") <= 2000),
	CONSTRAINT "budget_sources_checked_on_check" CHECK("budget_sources"."checked_on" is null or date("budget_sources"."checked_on") is "budget_sources"."checked_on")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budget_sources_position_unique` ON `budget_sources` (`budget_id`,`position`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fiscal_year` integer NOT NULL,
	`stage` text DEFAULT 'proposed' NOT NULL,
	`as_of_date` text,
	`total_thousand_yen` integer,
	`previous_total_thousand_yen` integer,
	`note` text,
	`session_id` integer,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`published_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "budgets_fiscal_year_check" CHECK("budgets"."fiscal_year" between 2019 and 2100),
	CONSTRAINT "budgets_stage_check" CHECK("budgets"."stage" in ('proposed', 'enacted')),
	CONSTRAINT "budgets_as_of_date_check" CHECK("budgets"."as_of_date" is null or date("budgets"."as_of_date") is "budgets"."as_of_date"),
	CONSTRAINT "budgets_total_check" CHECK("budgets"."total_thousand_yen" is null or "budgets"."total_thousand_yen" between 0 and 100000000000),
	CONSTRAINT "budgets_previous_total_check" CHECK("budgets"."previous_total_thousand_yen" is null or "budgets"."previous_total_thousand_yen" between 0 and 100000000000),
	CONSTRAINT "budgets_note_check" CHECK("budgets"."note" is null or (length(trim("budgets"."note")) > 0 and length("budgets"."note") <= 300)),
	CONSTRAINT "budgets_publish_status_check" CHECK("budgets"."publish_status" in ('draft', 'published')),
	CONSTRAINT "budgets_published_check" CHECK("budgets"."publish_status" = 'draft' or ("budgets"."total_thousand_yen" is not null and "budgets"."as_of_date" is not null and "budgets"."published_at" is not null)),
	CONSTRAINT "budgets_published_at_check" CHECK("budgets"."publish_status" = 'published' or "budgets"."published_at" is null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `budgets_fiscal_year_unique` ON `budgets` (`fiscal_year`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'ai_draft_started', 'ai_draft_imported', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted', 'question_notices_published', 'question_notices_unpublished', 'question_notices_discarded', 'budget_published', 'budget_updated', 'budget_unpublished')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme', 'question_notices', 'budget'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);