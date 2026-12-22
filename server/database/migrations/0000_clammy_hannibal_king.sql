CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`category` text NOT NULL,
	`year_approx` integer NOT NULL,
	`year_end` integer,
	`date_precision` text DEFAULT 'year' NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`address_hint` text,
	`credit_name` text,
	`image_key` text NOT NULL,
	`thumb_key` text NOT NULL,
	`width` integer,
	`height` integer,
	`status` text DEFAULT 'pending' NOT NULL,
	`rejection_reason` text,
	`uploader_ip_hash` text,
	`created_at` integer NOT NULL,
	`moderated_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_photos_status_coords` ON `photos` (`status`,`lat`,`lng`);--> statement-breakpoint
CREATE INDEX `idx_photos_status_year` ON `photos` (`status`,`year_approx`);--> statement-breakpoint
CREATE INDEX `idx_photos_status_category` ON `photos` (`status`,`category`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`reason` text NOT NULL,
	`details` text,
	`reporter_ip_hash` text,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_reports_status` ON `reports` (`status`);--> statement-breakpoint
CREATE INDEX `idx_reports_photo_id` ON `reports` (`photo_id`);