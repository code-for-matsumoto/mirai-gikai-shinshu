CREATE TABLE `assembly_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`session_number` integer,
	`opened_on` text,
	`closed_on` text,
	`source_url` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	CONSTRAINT "assembly_sessions_kind_check" CHECK("assembly_sessions"."kind" in ('regular', 'extraordinary')),
	CONSTRAINT "assembly_sessions_year_check" CHECK("assembly_sessions"."year" between 1947 and 9999),
	CONSTRAINT "assembly_sessions_month_check" CHECK("assembly_sessions"."month" between 1 and 12),
	CONSTRAINT "assembly_sessions_session_number_check" CHECK("assembly_sessions"."session_number" is null or "assembly_sessions"."session_number" >= 1),
	CONSTRAINT "assembly_sessions_opened_on_check" CHECK("assembly_sessions"."opened_on" is null or date("assembly_sessions"."opened_on") is "assembly_sessions"."opened_on"),
	CONSTRAINT "assembly_sessions_closed_on_check" CHECK("assembly_sessions"."closed_on" is null or date("assembly_sessions"."closed_on") is "assembly_sessions"."closed_on"),
	CONSTRAINT "assembly_sessions_period_check" CHECK("assembly_sessions"."opened_on" is null or "assembly_sessions"."closed_on" is null or "assembly_sessions"."closed_on" >= "assembly_sessions"."opened_on")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assembly_sessions_kind_year_month_unique` ON `assembly_sessions` (`kind`,`year`,`month`);--> statement-breakpoint
CREATE UNIQUE INDEX `assembly_sessions_session_number_unique` ON `assembly_sessions` (`session_number`);--> statement-breakpoint
CREATE TABLE `bill_deliberation_steps` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`step` text NOT NULL,
	`occurred_on` text NOT NULL,
	`committee_name` text,
	`result` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_deliberation_steps_step_check" CHECK("bill_deliberation_steps"."step" in ('introduced', 'referred', 'committee_decided', 'decided')),
	CONSTRAINT "bill_deliberation_steps_occurred_on_check" CHECK("bill_deliberation_steps"."occurred_on" is null or date("bill_deliberation_steps"."occurred_on") is "bill_deliberation_steps"."occurred_on"),
	CONSTRAINT "bill_deliberation_steps_committee_name_check" CHECK(("bill_deliberation_steps"."step" in ('referred', 'committee_decided')) = ("bill_deliberation_steps"."committee_name" is not null)),
	CONSTRAINT "bill_deliberation_steps_result_check" CHECK("bill_deliberation_steps"."result" in ('passed', 'passed_as_is', 'passed_amended', 'rejected', 'consented', 'not_consented', 'certified', 'not_certified', 'passed_as_is_and_certified', 'approved', 'not_approved', 'continued', 'withdrawn', 'unfinished')),
	CONSTRAINT "bill_deliberation_steps_result_step_check" CHECK(("bill_deliberation_steps"."step" in ('committee_decided', 'decided')) = ("bill_deliberation_steps"."result" is not null))
);
--> statement-breakpoint
CREATE INDEX `bill_deliberation_steps_bill_id_idx` ON `bill_deliberation_steps` (`bill_id`);--> statement-breakpoint
CREATE TABLE `bills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`number_series` text NOT NULL,
	`number` integer NOT NULL,
	`title` text NOT NULL,
	`kind` text DEFAULT 'unknown' NOT NULL,
	`submitter` text NOT NULL,
	`submitting_committee` text,
	`introduced_on` text,
	`decided_on` text,
	`result` text,
	`source_url` text NOT NULL,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "bills_number_series_check" CHECK("bills"."number_series" in ('governor', 'report', 'member', 'committee')),
	CONSTRAINT "bills_number_check" CHECK("bills"."number" >= 1),
	CONSTRAINT "bills_title_check" CHECK(length(trim("bills"."title")) > 0),
	CONSTRAINT "bills_kind_check" CHECK("bills"."kind" in ('budget', 'ordinance', 'case', 'personnel', 'accounts', 'opinion', 'resolution', 'rule', 'report', 'other', 'unknown')),
	CONSTRAINT "bills_submitter_check" CHECK("bills"."submitter" in ('governor', 'member', 'committee')),
	CONSTRAINT "bills_submitter_by_series_check" CHECK(("bills"."number_series" = 'governor' and "bills"."submitter" = 'governor') or ("bills"."number_series" = 'report' and "bills"."submitter" = 'governor') or ("bills"."number_series" = 'member' and "bills"."submitter" = 'member') or ("bills"."number_series" = 'committee' and "bills"."submitter" = 'committee')),
	CONSTRAINT "bills_submitting_committee_check" CHECK("bills"."submitting_committee" is null or "bills"."submitter" = 'committee'),
	CONSTRAINT "bills_introduced_on_check" CHECK("bills"."introduced_on" is null or date("bills"."introduced_on") is "bills"."introduced_on"),
	CONSTRAINT "bills_decided_on_check" CHECK("bills"."decided_on" is null or date("bills"."decided_on") is "bills"."decided_on"),
	CONSTRAINT "bills_decided_after_introduced_check" CHECK("bills"."introduced_on" is null or "bills"."decided_on" is null or "bills"."decided_on" >= "bills"."introduced_on"),
	CONSTRAINT "bills_result_check" CHECK("bills"."result" in ('passed', 'passed_as_is', 'passed_amended', 'rejected', 'consented', 'not_consented', 'certified', 'not_certified', 'passed_as_is_and_certified', 'approved', 'not_approved', 'continued', 'withdrawn', 'unfinished')),
	CONSTRAINT "bills_result_decided_on_check" CHECK(("bills"."result" is null) = ("bills"."decided_on" is null)),
	CONSTRAINT "bills_publish_status_check" CHECK("bills"."publish_status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bills_session_number_unique` ON `bills` (`session_id`,`number_series`,`number`);