ALTER TABLE `photos` ADD `country_code` text;--> statement-breakpoint
CREATE INDEX `idx_photos_status_country` ON `photos` (`status`,`country_code`);