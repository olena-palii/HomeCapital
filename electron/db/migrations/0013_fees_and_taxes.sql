DROP VIEW `taxes_list`;--> statement-breakpoint
DROP VIEW `commissions_list`;--> statement-breakpoint
-- hand-written: dropping a table deletes its converted amounts, so they are kept aside
CREATE TABLE `__kept_taxes_converted` AS SELECT * FROM `taxes_converted`;--> statement-breakpoint
CREATE TABLE `__kept_commissions_converted` AS SELECT * FROM `commissions_converted`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_taxes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`country` text,
	`type` text DEFAULT 'unknown' NOT NULL,
	`year` integer,
	`tax_year` integer GENERATED ALWAYS AS (coalesce("year", cast(strftime('%Y', "date") as integer))) VIRTUAL NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`country`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO `__new_taxes`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "country", "type", "year", "description") SELECT "id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "country", CASE "type" WHEN 'other' THEN 'unknown' ELSE "type" END, NULL, "description" FROM `taxes`;--> statement-breakpoint
DROP TABLE `taxes`;--> statement-breakpoint
ALTER TABLE `__new_taxes` RENAME TO `taxes`;--> statement-breakpoint
CREATE TABLE `__new_commissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`type` text DEFAULT 'unknown' NOT NULL,
	`investment` integer DEFAULT false NOT NULL,
	`institution_id` integer,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO `__new_commissions`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "type", "investment", "institution_id", "description") SELECT "id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", CASE "type" WHEN 'other' THEN 'unknown' WHEN 'investment' THEN 'broker' ELSE "type" END, "type" = 'investment', NULL, "description" FROM `commissions`;--> statement-breakpoint
DROP TABLE `commissions`;--> statement-breakpoint
ALTER TABLE `__new_commissions` RENAME TO `commissions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
INSERT INTO `taxes_converted` SELECT * FROM `__kept_taxes_converted`;--> statement-breakpoint
DROP TABLE `__kept_taxes_converted`;--> statement-breakpoint
INSERT INTO `commissions_converted` SELECT * FROM `__kept_commissions_converted`;--> statement-breakpoint
DROP TABLE `__kept_commissions_converted`;--> statement-breakpoint
ALTER TABLE `categories` ADD `target` text DEFAULT 'expenses' NOT NULL;--> statement-breakpoint
ALTER TABLE `income_categories` ADD `tax_rate` real;--> statement-breakpoint
CREATE VIEW `taxes_list` AS select "taxes"."id", "taxes"."created_at", "taxes"."updated_at", "taxes"."origin", "taxes"."date", "taxes"."original_amount", "taxes"."original_currency", "taxes"."country", "taxes"."type", "taxes"."year", "taxes"."tax_year", "taxes"."description", "taxes_converted"."currency", "taxes_converted"."amount", "taxes_converted"."rate_match" from "taxes" inner join "taxes_converted" on "taxes_converted"."source_id" = "taxes"."id";--> statement-breakpoint
CREATE VIEW `commissions_list` AS select "commissions"."id", "commissions"."created_at", "commissions"."updated_at", "commissions"."origin", "commissions"."date", "commissions"."original_amount", "commissions"."original_currency", "commissions"."type", "commissions"."investment", "commissions"."institution_id", "commissions"."description", "commissions_converted"."currency", "commissions_converted"."amount", "commissions_converted"."rate_match" from "commissions" inner join "commissions_converted" on "commissions_converted"."source_id" = "commissions"."id";
