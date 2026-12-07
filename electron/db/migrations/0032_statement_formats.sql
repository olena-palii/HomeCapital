CREATE TABLE `account_identifiers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`account_id` integer NOT NULL,
	`value` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `account_identifiers_account_value` ON `account_identifiers` (`account_id`,`value`);--> statement-breakpoint
INSERT INTO `account_identifiers` (`account_id`, `value`, `origin`) SELECT `id`, `last_four`, `origin` FROM `accounts` WHERE `last_four` IS NOT NULL;--> statement-breakpoint
CREATE TABLE `statement_formats` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`name` text NOT NULL,
	`institution_id` integer NOT NULL,
	`account_id` integer,
	`header` text NOT NULL,
	`steps` text NOT NULL,
	`last_used_at` integer,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `statement_formats_name` ON `statement_formats` (lower("name"));