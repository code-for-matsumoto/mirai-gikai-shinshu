CREATE TABLE `bill_change_candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`changes` text NOT NULL,
	`source_url` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`detected_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`resolved_at` text,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_change_candidates_status_check" CHECK("bill_change_candidates"."status" in ('pending', 'applied', 'dismissed')),
	CONSTRAINT "bill_change_candidates_changes_check" CHECK(json_valid("bill_change_candidates"."changes") and json_type("bill_change_candidates"."changes") = 'array' and json_array_length("bill_change_candidates"."changes") > 0),
	CONSTRAINT "bill_change_candidates_resolved_at_check" CHECK(("bill_change_candidates"."status" = 'pending') = ("bill_change_candidates"."resolved_at" is null))
);
--> statement-breakpoint
CREATE INDEX `bill_change_candidates_bill_id_idx` ON `bill_change_candidates` (`bill_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bill_change_candidates_pending_unique` ON `bill_change_candidates` (`bill_id`) WHERE "bill_change_candidates"."status" = 'pending';--> statement-breakpoint
CREATE TABLE `fetch_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`page_kind` text NOT NULL,
	`session_id` integer,
	`fetched_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`http_status` integer,
	`content_hash` text,
	`changed` integer,
	`outcome` text NOT NULL,
	`error_kind` text,
	`error_message` text,
	`summary` text,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "fetch_records_page_kind_check" CHECK("fetch_records"."page_kind" in ('session_list', 'session', 'schedule', 'bill_list')),
	CONSTRAINT "fetch_records_outcome_check" CHECK("fetch_records"."outcome" in ('succeeded', 'unreadable', 'fetch_failed', 'import_failed')),
	CONSTRAINT "fetch_records_changed_check" CHECK("fetch_records"."changed" is null or "fetch_records"."changed" in (0, 1)),
	CONSTRAINT "fetch_records_error_check" CHECK(("fetch_records"."outcome" = 'succeeded') = ("fetch_records"."error_kind" is null)),
	CONSTRAINT "fetch_records_summary_check" CHECK("fetch_records"."summary" is null or json_valid("fetch_records"."summary"))
);
--> statement-breakpoint
CREATE INDEX `fetch_records_url_fetched_at_idx` ON `fetch_records` (`url`,`fetched_at`);--> statement-breakpoint
ALTER TABLE `bills` ADD `kind_set_manually` integer DEFAULT false NOT NULL;