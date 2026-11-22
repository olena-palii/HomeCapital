CREATE TABLE `rate_syncs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`from_currency` text NOT NULL,
	`to_currency` text NOT NULL,
	`synced_from` text NOT NULL,
	`synced_to` text NOT NULL,
	FOREIGN KEY (`from_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rate_syncs_pair_from` ON `rate_syncs` (`from_currency`,`to_currency`,`synced_from`);