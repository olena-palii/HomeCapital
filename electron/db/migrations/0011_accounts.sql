CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`institution_id` integer NOT NULL,
	`name` text NOT NULL,
	`currency` text,
	`type` text DEFAULT 'account' NOT NULL,
	`last_four` text,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP VIEW `balances_list`;
--> statement-breakpoint
CREATE TABLE `__new_balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`account_id` integer NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP TABLE `balances`;
--> statement-breakpoint
ALTER TABLE `__new_balances` RENAME TO `balances`;
--> statement-breakpoint
CREATE VIEW `balances_list` AS select "balances"."id", "balances"."created_at", "balances"."updated_at", "balances"."origin", "balances"."date", "balances"."original_amount", "balances"."original_currency", "balances"."account_id", "balances"."description", "balances_converted"."currency", "balances_converted"."amount", "balances_converted"."rate_match", "institutions"."id" as "institution_id", "institutions"."name" as "institution_name", "institutions"."kind" as "institution_kind", "accounts"."name" as "account_name", "accounts"."type" as "account_type", "accounts"."last_four" as "last_four", "accounts"."currency" as "account_currency", "accounts"."status" as "account_status" from "balances" inner join "balances_converted" on "balances_converted"."source_id" = "balances"."id" inner join "accounts" on "accounts"."id" = "balances"."account_id" inner join "institutions" on "institutions"."id" = "accounts"."institution_id";
--> statement-breakpoint
-- hand-written
DELETE FROM `balances_converted`;
