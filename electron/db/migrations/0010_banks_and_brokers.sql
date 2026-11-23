CREATE TABLE `institutions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`code` text,
	`name` text NOT NULL,
	`kind` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `institutions_code_unique` ON `institutions` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `institutions_name_unique` ON `institutions` (`name`);--> statement-breakpoint
DROP VIEW `dividends_list`;--> statement-breakpoint
DROP VIEW `balances_list`;--> statement-breakpoint
CREATE TABLE `__new_dividends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`broker_id` integer NOT NULL,
	`stock` text NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`broker_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP TABLE `dividends`;--> statement-breakpoint
ALTER TABLE `__new_dividends` RENAME TO `dividends`;--> statement-breakpoint
DROP TABLE `brokers`;--> statement-breakpoint
CREATE TABLE `__new_balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`institution_id` integer DEFAULT 0 NOT NULL,
	`account_type` text,
	`last_four` text,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP TABLE `balances`;--> statement-breakpoint
ALTER TABLE `__new_balances` RENAME TO `balances`;--> statement-breakpoint
CREATE VIEW `dividends_list` AS select "dividends"."id", "dividends"."created_at", "dividends"."updated_at", "dividends"."origin", "dividends"."date", "dividends"."original_amount", "dividends"."original_currency", "dividends"."broker_id", "dividends"."stock", "dividends"."description", "dividends_converted"."currency", "dividends_converted"."amount", "dividends_converted"."rate_match" from "dividends" inner join "dividends_converted" on "dividends_converted"."source_id" = "dividends"."id";--> statement-breakpoint
CREATE VIEW `balances_list` AS select "balances"."id", "balances"."created_at", "balances"."updated_at", "balances"."origin", "balances"."date", "balances"."original_amount", "balances"."original_currency", "balances"."institution_id", "balances"."account_type", "balances"."last_four", "balances"."description", "balances_converted"."currency", "balances_converted"."amount", "balances_converted"."rate_match", "institutions"."name" as "institution_name", "institutions"."kind" as "institution_kind" from "balances" inner join "balances_converted" on "balances_converted"."source_id" = "balances"."id" inner join "institutions" on "institutions"."id" = "balances"."institution_id";--> statement-breakpoint
-- hand-written
DELETE FROM `dividends_converted`;--> statement-breakpoint
DELETE FROM `balances_converted`;--> statement-breakpoint
INSERT INTO `institutions` (`id`, `code`, `name`, `kind`, `origin`) VALUES (0, NULL, 'Cash', 'cash', 'preloaded');
