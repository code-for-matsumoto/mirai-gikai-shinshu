-- void:allow-destructive
-- 請願・陳情（petitions）と、その変更の候補（petition_change_candidates）のテーブルを足す。
-- fetch_records を作り直す（取得したページの種類の CHECK 制約に petition_list を足すため）。
-- 行は新しいテーブルに写してから、古いテーブルを消す。列（12列）と索引はそのままで、データは失わない。
CREATE TABLE `petition_change_candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`petition_id` integer NOT NULL,
	`changes` text NOT NULL,
	`source_url` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`detected_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`resolved_at` text,
	FOREIGN KEY (`petition_id`) REFERENCES `petitions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "petition_change_candidates_status_check" CHECK("petition_change_candidates"."status" in ('pending', 'applied', 'dismissed')),
	CONSTRAINT "petition_change_candidates_changes_check" CHECK(json_valid("petition_change_candidates"."changes") and json_type("petition_change_candidates"."changes") = 'array' and json_array_length("petition_change_candidates"."changes") > 0),
	CONSTRAINT "petition_change_candidates_resolved_at_check" CHECK(("petition_change_candidates"."status" = 'pending') = ("petition_change_candidates"."resolved_at" is null))
);
--> statement-breakpoint
CREATE INDEX `petition_change_candidates_petition_id_idx` ON `petition_change_candidates` (`petition_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `petition_change_candidates_pending_unique` ON `petition_change_candidates` (`petition_id`) WHERE "petition_change_candidates"."status" = 'pending';--> statement-breakpoint
CREATE TABLE `petitions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`kind` text NOT NULL,
	`number` integer NOT NULL,
	`title` text NOT NULL,
	`title_set_manually` integer DEFAULT false NOT NULL,
	`committee_name` text,
	`result` text,
	`decided_on` text,
	`source_url` text NOT NULL,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `assembly_sessions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "petitions_kind_check" CHECK("petitions"."kind" in ('seigan', 'chinjo')),
	CONSTRAINT "petitions_number_check" CHECK("petitions"."number" >= 1),
	CONSTRAINT "petitions_title_check" CHECK(length(trim("petitions"."title")) > 0),
	CONSTRAINT "petitions_committee_name_check" CHECK("petitions"."committee_name" is null or length(trim("petitions"."committee_name")) > 0),
	CONSTRAINT "petitions_result_check" CHECK("petitions"."result" in ('adopted', 'rejected', 'continued', 'withdrawn', 'unfinished')),
	CONSTRAINT "petitions_decided_on_check" CHECK("petitions"."decided_on" is null or date("petitions"."decided_on") is "petitions"."decided_on"),
	CONSTRAINT "petitions_decided_on_result_check" CHECK("petitions"."decided_on" is null or "petitions"."result" is not null),
	CONSTRAINT "petitions_publish_status_check" CHECK("petitions"."publish_status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `petitions_session_kind_number_unique` ON `petitions` (`session_id`,`kind`,`number`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_fetch_records` (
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
	CONSTRAINT "fetch_records_page_kind_check" CHECK("__new_fetch_records"."page_kind" in ('session_list', 'session', 'schedule', 'bill_list', 'petition_list', 'roster_index', 'faction_roster', 'district_roster', 'committee_roster')),
	CONSTRAINT "fetch_records_outcome_check" CHECK("__new_fetch_records"."outcome" in ('succeeded', 'unreadable', 'fetch_failed', 'import_failed')),
	CONSTRAINT "fetch_records_changed_check" CHECK("__new_fetch_records"."changed" is null or "__new_fetch_records"."changed" in (0, 1)),
	CONSTRAINT "fetch_records_error_check" CHECK(("__new_fetch_records"."outcome" = 'succeeded') = ("__new_fetch_records"."error_kind" is null)),
	CONSTRAINT "fetch_records_summary_check" CHECK("__new_fetch_records"."summary" is null or json_valid("__new_fetch_records"."summary"))
);
--> statement-breakpoint
INSERT INTO `__new_fetch_records`("id", "url", "page_kind", "session_id", "fetched_at", "http_status", "content_hash", "changed", "outcome", "error_kind", "error_message", "summary") SELECT "id", "url", "page_kind", "session_id", "fetched_at", "http_status", "content_hash", "changed", "outcome", "error_kind", "error_message", "summary" FROM `fetch_records`;--> statement-breakpoint
DROP TABLE `fetch_records`;--> statement-breakpoint
ALTER TABLE `__new_fetch_records` RENAME TO `fetch_records`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `fetch_records_url_fetched_at_idx` ON `fetch_records` (`url`,`fetched_at`);