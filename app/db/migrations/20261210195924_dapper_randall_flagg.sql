-- void:allow-destructive
-- audit_logs を作り直す（操作の種類と対象の種類の CHECK 制約に、注目の議案とテーマを足すため。
-- 請願・陳情（petition_*・petition）と誤りの報告（error_report_*・error_report）の値は、
-- 前のマイグレーションのまま残す）。
-- 8つの列をすべて新しいテーブルに写してから、古いテーブルを消して名前を変える。行も列も失わない。
CREATE TABLE `bill_themes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bill_id` integer NOT NULL,
	`theme_id` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	FOREIGN KEY (`bill_id`) REFERENCES `bills`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`theme_id`) REFERENCES `themes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bill_themes_bill_theme_unique` ON `bill_themes` (`bill_id`,`theme_id`);--> statement-breakpoint
CREATE INDEX `bill_themes_theme_id_idx` ON `bill_themes` (`theme_id`);--> statement-breakpoint
CREATE TABLE `themes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')) NOT NULL,
	CONSTRAINT "themes_slug_check" CHECK(length("themes"."slug") between 1 and 40 and "themes"."slug" not glob '*[^a-z0-9-]*' and "themes"."slug" not glob '-*' and "themes"."slug" not glob '*-' and "themes"."slug" not glob '*--*'),
	CONSTRAINT "themes_name_check" CHECK(length(trim("themes"."name")) > 0 and length("themes"."name") <= 20),
	CONSTRAINT "themes_description_check" CHECK(length("themes"."description") <= 120),
	CONSTRAINT "themes_sort_order_check" CHECK("themes"."sort_order" between 0 and 9999)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `themes_slug_unique` ON `themes` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `themes_name_unique` ON `themes` (`name`);--> statement-breakpoint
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
	CONSTRAINT "audit_logs_action_check" CHECK("__new_audit_logs"."action" in ('admin_created', 'admin_suspended', 'admin_resumed', 'admin_two_factor_reset', 'admin_password_reset', 'password_changed', 'two_factor_enabled', 'two_factor_disabled', 'backup_codes_regenerated', 'bill_published', 'bill_unpublished', 'explanation_published', 'explanation_updated', 'explanation_unpublished', 'correction_added', 'preview_created', 'preview_recreated', 'preview_deleted', 'roster_published', 'roster_discarded', 'petition_published', 'petition_unpublished', 'error_report_resolved', 'error_report_reopened', 'bill_featured', 'bill_unfeatured', 'theme_created', 'theme_updated', 'theme_deleted')),
	CONSTRAINT "audit_logs_target_type_check" CHECK("__new_audit_logs"."target_type" in ('admin', 'bill', 'roster', 'petition', 'error_report', 'theme'))
);
--> statement-breakpoint
INSERT INTO `__new_audit_logs`("id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at") SELECT "id", "actor_user_id", "actor_name", "action", "target_type", "target_id", "target_label", "created_at" FROM `audit_logs`;--> statement-breakpoint
DROP TABLE `audit_logs`;--> statement-breakpoint
ALTER TABLE `__new_audit_logs` RENAME TO `audit_logs`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_target_idx` ON `audit_logs` (`target_type`,`target_id`);--> statement-breakpoint
ALTER TABLE `bills` ADD `featured_at` text;
--> statement-breakpoint
-- 最初のテーマ（#24）。ステージング・本番でも同じ slug（公開ページの URL）にするため、
-- 管理画面からではなく、マイグレーションで入れる。名前・説明・並び順は、あとで管理画面から直せる。
-- 同じ slug・名前のテーマがすでにあれば、入れずに飛ばす（INSERT OR IGNORE）。
INSERT OR IGNORE INTO `themes` (`slug`, `name`, `description`, `sort_order`) VALUES
	('childcare', '子育て', '保育所や認定こども園、子どもの医療費、ひとり親の家庭への支援など、子どもを育てる家庭に関わる議案です。', 10),
	('health-welfare', '医療・福祉', '病院や医師の確保、介護、障がいのある人への支援、暮らしに困っている人への支援などに関わる議案です。', 20),
	('education', '教育', '県立高校や特別支援学校、先生の確保、いじめや不登校への対応など、学校と学びに関わる議案です。', 30),
	('transportation', '交通', '道路や橋、鉄道やバス、松本空港など、移動と交通に関わる議案です。', 40),
	('disaster-prevention', '防災', '地震・大雨・大雪への備え、川や砂防の工事、災害からの復旧などに関わる議案です。', 50),
	('industry', '産業', '農業・林業・観光・ものづくりや、働く場づくりなど、県内の仕事と産業に関わる議案です。', 60),
	('environment', '環境', '自然の保護、ごみとリサイクル、温暖化への対策、景観などに関わる議案です。', 70),
	('tax-finance', '税・財政', '県の予算と決算、県税、県の借金や基金など、県のお金の集め方と使い方に関わる議案です。', 80);