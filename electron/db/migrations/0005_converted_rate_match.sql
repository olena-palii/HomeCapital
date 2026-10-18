DROP VIEW `expenses_list`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_expenses_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `expenses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_expenses_converted`("id", "source_id", "date", "original_amount", "original_currency", "currency", "amount", "rate_match") SELECT "id", "source_id", "date", "original_amount", "original_currency", "currency", "amount", CASE "exact" WHEN 1 THEN 'exact' WHEN 0 THEN 'nearest' ELSE 'missing' END FROM `expenses_converted`;--> statement-breakpoint
DROP TABLE `expenses_converted`;--> statement-breakpoint
ALTER TABLE `__new_expenses_converted` RENAME TO `expenses_converted`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `expenses_converted_currency_pair_date` ON `expenses_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `expenses_converted_source_currency` ON `expenses_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE VIEW `expenses_list` AS select "expenses"."id", "expenses"."created_at", "expenses"."updated_at", "expenses"."origin", "expenses"."date", "expenses"."original_amount", "expenses"."original_currency", "expenses"."category_id", "expenses"."mandatory", "expenses"."regular", "expenses"."description", "expenses_converted"."currency", "expenses_converted"."amount", "expenses_converted"."rate_match" from "expenses" inner join "expenses_converted" on "expenses_converted"."source_id" = "expenses"."id";
