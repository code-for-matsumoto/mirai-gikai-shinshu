CREATE TABLE `bill_explanation_publish_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`explanation_id` integer NOT NULL,
	`action` text NOT NULL,
	`actor_user_id` text NOT NULL,
	`actor_name` text NOT NULL,
	`occurred_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`headline` text,
	`summary` text,
	`body` text,
	`origin` text,
	`sources` text,
	FOREIGN KEY (`explanation_id`) REFERENCES `bill_explanations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_explanation_publish_events_action_check" CHECK("bill_explanation_publish_events"."action" in ('published', 'updated', 'unpublished')),
	CONSTRAINT "bill_explanation_publish_events_origin_check" CHECK("bill_explanation_publish_events"."origin" in ('human', 'ai_draft')),
	CONSTRAINT "bill_explanation_publish_events_version_check" CHECK(("bill_explanation_publish_events"."action" = 'unpublished') = ("bill_explanation_publish_events"."headline" is null and "bill_explanation_publish_events"."summary" is null and "bill_explanation_publish_events"."body" is null and "bill_explanation_publish_events"."origin" is null and "bill_explanation_publish_events"."sources" is null))
);
--> statement-breakpoint
CREATE INDEX `bill_explanation_publish_events_explanation_idx` ON `bill_explanation_publish_events` (`explanation_id`);--> statement-breakpoint
CREATE TABLE `bill_explanations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`level` text NOT NULL,
	`headline` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`origin` text NOT NULL,
	`sources` text NOT NULL,
	`publish_status` text DEFAULT 'draft' NOT NULL,
	`published_headline` text,
	`published_summary` text,
	`published_body` text,
	`published_origin` text,
	`published_sources` text,
	`published_at` text,
	`first_published_at` text,
	`revision` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_explanations_level_check" CHECK("bill_explanations"."level" in ('standard', 'detailed')),
	CONSTRAINT "bill_explanations_headline_check" CHECK(length(trim("bill_explanations"."headline")) > 0),
	CONSTRAINT "bill_explanations_origin_check" CHECK("bill_explanations"."origin" in ('human', 'ai_draft')),
	CONSTRAINT "bill_explanations_sources_check" CHECK(json_valid("bill_explanations"."sources") and json_type("bill_explanations"."sources") = 'array'),
	CONSTRAINT "bill_explanations_publish_status_check" CHECK("bill_explanations"."publish_status" in ('draft', 'published')),
	CONSTRAINT "bill_explanations_published_origin_check" CHECK("bill_explanations"."published_origin" in ('human', 'ai_draft')),
	CONSTRAINT "bill_explanations_published_sources_check" CHECK("bill_explanations"."published_sources" is null or (json_valid("bill_explanations"."published_sources") and json_type("bill_explanations"."published_sources") = 'array')),
	CONSTRAINT "bill_explanations_published_version_check" CHECK(("bill_explanations"."publish_status" = 'published') = ("bill_explanations"."published_headline" is not null and "bill_explanations"."published_summary" is not null and "bill_explanations"."published_body" is not null and "bill_explanations"."published_origin" is not null and "bill_explanations"."published_sources" is not null and "bill_explanations"."published_at" is not null and "bill_explanations"."first_published_at" is not null)),
	CONSTRAINT "bill_explanations_unpublished_version_check" CHECK("bill_explanations"."publish_status" = 'published' or ("bill_explanations"."published_headline" is null and "bill_explanations"."published_summary" is null and "bill_explanations"."published_body" is null and "bill_explanations"."published_origin" is null and "bill_explanations"."published_sources" is null and "bill_explanations"."published_at" is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_explanations_bill_level_unique` ON `bill_explanations` (`bill_id`,`level`);--> statement-breakpoint
CREATE TABLE `bill_preview_tokens` (
	`bill_id` integer PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "bill_preview_tokens_token_check" CHECK(length("bill_preview_tokens"."token") >= 32)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_preview_tokens_token_unique` ON `bill_preview_tokens` (`token`);--> statement-breakpoint
CREATE TABLE `corrections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`corrected_on` text NOT NULL,
	`bill_id` integer,
	`page_path` text NOT NULL,
	`page_title` text NOT NULL,
	`summary` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "corrections_corrected_on_check" CHECK("corrections"."corrected_on" is not null and ("corrections"."corrected_on" is null or date("corrections"."corrected_on") is "corrections"."corrected_on")),
	CONSTRAINT "corrections_page_path_check" CHECK(substr("corrections"."page_path", 1, 1) = '/'),
	CONSTRAINT "corrections_text_check" CHECK(length(trim("corrections"."page_title")) > 0 and length(trim("corrections"."summary")) > 0 and length(trim("corrections"."reason")) > 0)
);
--> statement-breakpoint
CREATE INDEX `corrections_bill_id_idx` ON `corrections` (`bill_id`);