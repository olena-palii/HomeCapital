CREATE TABLE `expenses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`category_id` integer NOT NULL,
	`mandatory` integer DEFAULT false NOT NULL,
	`regular` integer DEFAULT false NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `expenses_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`exact` integer,
	FOREIGN KEY (`source_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `expenses_converted_currency_pair_date` ON `expenses_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `expenses_converted_source_currency` ON `expenses_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE VIEW `expenses_list` AS select "expenses"."id", "expenses"."created_at", "expenses"."updated_at", "expenses"."origin", "expenses"."date", "expenses"."original_amount", "expenses"."original_currency", "expenses"."category_id", "expenses"."mandatory", "expenses"."regular", "expenses"."description", "expenses_converted"."currency", "expenses_converted"."amount", "expenses_converted"."exact" from "expenses" inner join "expenses_converted" on "expenses_converted"."source_id" = "expenses"."id";