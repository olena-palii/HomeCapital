CREATE TABLE `crypto_currencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `crypto_currencies_code_unique` ON `crypto_currencies` (`code`);--> statement-breakpoint
DROP VIEW `transfers_list`;--> statement-breakpoint
DROP VIEW `transfers_flat`;--> statement-breakpoint
DROP VIEW `transfer_sides_list`;--> statement-breakpoint
CREATE TABLE `__kept_transfer_sides_converted` AS SELECT * FROM `transfer_sides_converted`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transfer_sides` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`transfer_id` integer NOT NULL,
	`direction` text NOT NULL,
	`account_id` integer NOT NULL,
	`description` text,
	FOREIGN KEY (`transfer_id`) REFERENCES `transfers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
INSERT INTO `__new_transfer_sides`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "transfer_id", "direction", "account_id", "description") SELECT "id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "transfer_id", "direction", "account_id", "description" FROM `transfer_sides`;--> statement-breakpoint
DROP TABLE `transfer_sides`;--> statement-breakpoint
ALTER TABLE `__new_transfer_sides` RENAME TO `transfer_sides`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `transfer_sides_direction` ON `transfer_sides` (`transfer_id`,`direction`);--> statement-breakpoint
INSERT OR IGNORE INTO `transfer_sides_converted` SELECT * FROM `__kept_transfer_sides_converted`;--> statement-breakpoint
DROP TABLE `__kept_transfer_sides_converted`;--> statement-breakpoint
CREATE VIEW `transfer_sides_list` AS select "transfer_sides"."id", "transfer_sides"."created_at", "transfer_sides"."updated_at", "transfer_sides"."origin", "transfer_sides"."date", "transfer_sides"."original_amount", "transfer_sides"."original_currency", "transfer_sides"."transfer_id", "transfer_sides"."direction", "transfer_sides"."account_id", "transfer_sides"."description", "transfer_sides_converted"."currency", "transfer_sides_converted"."amount", "transfer_sides_converted"."rate_match" from "transfer_sides" inner join "transfer_sides_converted" on "transfer_sides_converted"."source_id" = "transfer_sides"."id";--> statement-breakpoint
CREATE VIEW `transfers_flat` AS select t.id, t.created_at, t.updated_at, t.origin, t.type, coalesce(o.date, i.date) as date, o.id as outgoing_id, o.account_id as from_account_id, o.date as sent_date, o.original_amount as sent_amount, o.original_currency as sent_currency, o.description as sent_description, i.id as incoming_id, i.account_id as to_account_id, i.date as received_date, i.original_amount as received_amount, i.original_currency as received_currency, i.description as received_description from transfers t left join transfer_sides o on o.transfer_id = t.id and o.direction = 'outgoing' left join transfer_sides i on i.transfer_id = t.id and i.direction = 'incoming';--> statement-breakpoint
CREATE VIEW `transfers_list` AS select t.id, t.created_at, t.updated_at, t.origin, t.type, coalesce(o.date, i.date) as date, o.id as outgoing_id, o.account_id as from_account_id, o.date as sent_date, o.original_amount as sent_amount, o.original_currency as sent_currency, o.description as sent_description, i.id as incoming_id, i.account_id as to_account_id, i.date as received_date, i.original_amount as received_amount, i.original_currency as received_currency, i.description as received_description, c.currency as currency, oc.amount as sent_converted, oc.rate_match as sent_rate_match, ic.amount as received_converted, ic.rate_match as received_rate_match from transfers t left join transfer_sides o on o.transfer_id = t.id and o.direction = 'outgoing' left join transfer_sides i on i.transfer_id = t.id and i.direction = 'incoming' join (select code as currency from currencies where "default" = 1) c left join transfer_sides_converted oc on oc.source_id = o.id and oc.currency = c.currency left join transfer_sides_converted ic on ic.source_id = i.id and ic.currency = c.currency;--> statement-breakpoint
CREATE VIEW `crypto_currencies_list` AS select c.id, c.created_at, c.updated_at, c.origin, c.code, c.name, coalesce((select round(sum(case when s.direction = 'incoming' then s.original_amount else -s.original_amount end), 8) from transfer_sides s join accounts a on a.id = s.account_id where a.type = 'crypto' and s.original_currency = c.code), 0) as quantity from crypto_currencies c;
