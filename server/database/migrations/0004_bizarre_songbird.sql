CREATE TABLE `location_suggestion_votes` (
	`suggestion_id` text NOT NULL,
	`voter_ip_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`suggestion_id`, `voter_ip_hash`),
	FOREIGN KEY (`suggestion_id`) REFERENCES `location_suggestions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `location_suggestions` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`proposed_lat` real NOT NULL,
	`proposed_lng` real NOT NULL,
	`reason` text NOT NULL,
	`proposed_address_hint` text,
	`proposer_name` text,
	`proposer_ip_hash` text,
	`votes_count` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_loc_sugg_photo_status` ON `location_suggestions` (`photo_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_loc_sugg_status_votes` ON `location_suggestions` (`status`,`votes_count`);