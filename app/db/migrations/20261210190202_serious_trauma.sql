ALTER TABLE `bills` ADD `published_at` text;--> statement-breakpoint
ALTER TABLE `bills` ADD `result_updated_at` text;--> statement-breakpoint
-- すでに公開している議案は、公開した日時の記録がないので、最後に更新した日時で埋める（更新情報のフィード用。#29）。
UPDATE `bills` SET `published_at` = `updated_at` WHERE `publish_status` = 'published';
