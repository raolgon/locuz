CREATE TABLE `photo_history` (
	`id` text PRIMARY KEY NOT NULL,
	`photo_id` text NOT NULL,
	`event_type` text NOT NULL,
	`summary` text NOT NULL,
	`details` text,
	`actor_name` text,
	`prev_lat` real,
	`prev_lng` real,
	`new_lat` real,
	`new_lng` real,
	`votes_count` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`photo_id`) REFERENCES `photos`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_photo_history_photo_created` ON `photo_history` (`photo_id`,`created_at`);