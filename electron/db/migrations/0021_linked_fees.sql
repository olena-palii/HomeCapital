DROP VIEW `dividends_list`;--> statement-breakpoint
CREATE TABLE `__kept_dividends_converted` AS SELECT * FROM `dividends_converted`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_dividends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`broker_id` integer NOT NULL,
	`stock_id` integer NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`broker_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_dividends`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "broker_id", "stock_id", "description") SELECT "id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "broker_id", "stock_id", "description" FROM `dividends`;--> statement-breakpoint
DROP TABLE `dividends`;--> statement-breakpoint
ALTER TABLE `__new_dividends` RENAME TO `dividends`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
INSERT OR IGNORE INTO `dividends_converted` SELECT * FROM `__kept_dividends_converted`;--> statement-breakpoint
DROP TABLE `__kept_dividends_converted`;--> statement-breakpoint
ALTER TABLE `taxes` ADD `withheld` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `taxes` ADD `income_id` integer REFERENCES incomes(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `taxes` ADD `transfer_id` integer REFERENCES transfers(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `taxes` ADD `investment_id` integer REFERENCES investments(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `taxes` ADD `dividend_id` integer REFERENCES dividends(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `commissions` ADD `income_id` integer REFERENCES incomes(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `commissions` ADD `transfer_id` integer REFERENCES transfers(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `commissions` ADD `investment_id` integer REFERENCES investments(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `commissions` ADD `dividend_id` integer REFERENCES dividends(id) ON DELETE set null;--> statement-breakpoint
DROP VIEW `taxes_list`;--> statement-breakpoint
DROP VIEW `commissions_list`;--> statement-breakpoint
CREATE VIEW `dividends_list` AS select "dividends"."id", "dividends"."created_at", "dividends"."updated_at", "dividends"."origin", "dividends"."date", "dividends"."original_amount", "dividends"."original_currency", "dividends"."broker_id", "dividends"."stock_id", "dividends"."description", "dividends_converted"."currency", "dividends_converted"."amount", "dividends_converted"."rate_match" from "dividends" inner join "dividends_converted" on "dividends_converted"."source_id" = "dividends"."id";--> statement-breakpoint
CREATE VIEW `taxes_list` AS select "taxes"."id", "taxes"."created_at", "taxes"."updated_at", "taxes"."origin", "taxes"."date", "taxes"."original_amount", "taxes"."original_currency", "taxes"."country", "taxes"."type", "taxes"."withheld", "taxes"."year", "taxes"."tax_year", "taxes"."description", "taxes"."income_id", "taxes"."transfer_id", "taxes"."investment_id", "taxes"."dividend_id", "taxes_converted"."currency", "taxes_converted"."amount", "taxes_converted"."rate_match" from "taxes" inner join "taxes_converted" on "taxes_converted"."source_id" = "taxes"."id";--> statement-breakpoint
CREATE VIEW `commissions_list` AS select "commissions"."id", "commissions"."created_at", "commissions"."updated_at", "commissions"."origin", "commissions"."date", "commissions"."original_amount", "commissions"."original_currency", "commissions"."type", "commissions"."investment", "commissions"."institution_id", "commissions"."description", "commissions"."income_id", "commissions"."transfer_id", "commissions"."investment_id", "commissions"."dividend_id", "commissions_converted"."currency", "commissions_converted"."amount", "commissions_converted"."rate_match" from "commissions" inner join "commissions_converted" on "commissions_converted"."source_id" = "commissions"."id";