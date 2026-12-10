CREATE TABLE `assembly_site_import_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workflow_instance_id` text NOT NULL,
	`trigger` text NOT NULL,
	`terms` text,
	`status` text DEFAULT 'running' NOT NULL,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`finished_at` text,
	`result` text,
	`error_message` text,
	CONSTRAINT "assembly_site_import_runs_trigger_check" CHECK("assembly_site_import_runs"."trigger" in ('cron', 'admin')),
	CONSTRAINT "assembly_site_import_runs_status_check" CHECK("assembly_site_import_runs"."status" in ('running', 'succeeded', 'failed')),
	CONSTRAINT "assembly_site_import_runs_finished_at_check" CHECK(("assembly_site_import_runs"."status" = 'running') = ("assembly_site_import_runs"."finished_at" is null)),
	CONSTRAINT "assembly_site_import_runs_terms_check" CHECK("assembly_site_import_runs"."terms" is null or (json_valid("assembly_site_import_runs"."terms") and json_type("assembly_site_import_runs"."terms") = 'array')),
	CONSTRAINT "assembly_site_import_runs_result_check" CHECK("assembly_site_import_runs"."result" is null or json_valid("assembly_site_import_runs"."result"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assembly_site_import_runs_instance_unique` ON `assembly_site_import_runs` (`workflow_instance_id`);--> statement-breakpoint
CREATE INDEX `assembly_site_import_runs_started_at_idx` ON `assembly_site_import_runs` (`started_at`);