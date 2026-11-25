CREATE TABLE `stocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`ticker` text NOT NULL,
	`asset_class` text,
	`currency` text,
	`description` text,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stocks_ticker_unique` ON `stocks` (`ticker`);--> statement-breakpoint
-- hand-written: every ticker of the stored dividends becomes a stock, and the dividends point at it
INSERT INTO `stocks` (`ticker`, `origin`) SELECT DISTINCT upper(trim(`stock`)), 'imported' FROM `dividends`;--> statement-breakpoint
DROP VIEW `dividends_list`;--> statement-breakpoint
-- hand-written: dropping a table deletes its converted amounts, so they are kept aside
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
	`category_id` integer DEFAULT 0 NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`broker_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `income_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_dividends`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "broker_id", "stock_id", "category_id", "description") SELECT d."id", d."created_at", d."updated_at", d."origin", d."date", d."original_amount", d."original_currency", d."broker_id", s."id", d."category_id", d."description" FROM `dividends` d INNER JOIN `stocks` s ON s."ticker" = upper(trim(d."stock"));--> statement-breakpoint
DROP TABLE `dividends`;--> statement-breakpoint
ALTER TABLE `__new_dividends` RENAME TO `dividends`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
DELETE FROM `dividends_converted`;--> statement-breakpoint
INSERT INTO `dividends_converted` SELECT * FROM `__kept_dividends_converted`;--> statement-breakpoint
DROP TABLE `__kept_dividends_converted`;--> statement-breakpoint
CREATE VIEW `dividends_list` AS select "dividends"."id", "dividends"."created_at", "dividends"."updated_at", "dividends"."origin", "dividends"."date", "dividends"."original_amount", "dividends"."original_currency", "dividends"."broker_id", "dividends"."stock_id", "dividends"."category_id", "dividends"."description", "dividends_converted"."currency", "dividends_converted"."amount", "dividends_converted"."rate_match" from "dividends" inner join "dividends_converted" on "dividends_converted"."source_id" = "dividends"."id";