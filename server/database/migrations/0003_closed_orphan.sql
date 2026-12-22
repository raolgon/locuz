ALTER TABLE `photos` ADD `location_precision` text DEFAULT 'exact' NOT NULL;--> statement-breakpoint
ALTER TABLE `photos` ADD `location_note` text;