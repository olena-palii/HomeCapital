CREATE TABLE `rates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`from_currency` text NOT NULL,
	`to_currency` text NOT NULL,
	`rate` real NOT NULL,
	FOREIGN KEY (`from_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rates_pair_date` ON `rates` (`from_currency`,`to_currency`,`date`);--> statement-breakpoint
ALTER TABLE `categories` ADD `updated_at` integer;--> statement-breakpoint
ALTER TABLE `categories` ADD `origin` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `currencies` ADD `updated_at` integer;--> statement-breakpoint
ALTER TABLE `currencies` ADD `origin` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
UPDATE `currencies` SET `origin` = 'preloaded';
