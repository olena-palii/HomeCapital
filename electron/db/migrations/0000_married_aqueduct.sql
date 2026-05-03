CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`name` text NOT NULL,
	`mandatory` integer DEFAULT false NOT NULL,
	`regular` integer DEFAULT false NOT NULL,
	`type` text DEFAULT 'expenses' NOT NULL,
	`color` text DEFAULT '#2563eb' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_name_unique` ON `categories` (`name`);