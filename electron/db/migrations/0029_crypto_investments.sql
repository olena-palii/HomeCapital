CREATE TABLE `crypto_investments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`exchange_id` integer NOT NULL,
	`asset_id` integer NOT NULL,
	`operation` text NOT NULL,
	`quantity` real NOT NULL,
	`price` real NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exchange_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_id`) REFERENCES `crypto_currencies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `crypto_investments_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `crypto_investments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `crypto_investments_converted_currency_pair_date` ON `crypto_investments_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `crypto_investments_converted_source_currency` ON `crypto_investments_converted` (`source_id`,`currency`);--> statement-breakpoint
DROP VIEW `crypto_currencies_list`;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_crypto_currencies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`code` text NOT NULL,
	`name` text
);
--> statement-breakpoint
INSERT INTO `__new_crypto_currencies`("id", "created_at", "updated_at", "origin", "code", "name") SELECT "id", "created_at", "updated_at", "origin", "code", "name" FROM `crypto_currencies`;--> statement-breakpoint
DROP TABLE `crypto_currencies`;--> statement-breakpoint
ALTER TABLE `__new_crypto_currencies` RENAME TO `crypto_currencies`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `crypto_currencies_code_unique` ON `crypto_currencies` (`code`);--> statement-breakpoint
ALTER TABLE `taxes` ADD `crypto_investment_id` integer REFERENCES crypto_investments(id) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `commissions` ADD `crypto_investment_id` integer REFERENCES crypto_investments(id) ON DELETE set null;--> statement-breakpoint
DROP VIEW `transfers_list`;--> statement-breakpoint
DROP VIEW `transfers_flat`;--> statement-breakpoint
DROP VIEW `transfer_sides_list`;--> statement-breakpoint
DELETE FROM `transfers` WHERE `id` IN (SELECT `transfer_id` FROM `transfer_sides` WHERE `original_currency` NOT IN (SELECT `code` FROM `currencies`));--> statement-breakpoint
UPDATE `accounts` SET `type` = 'account' WHERE `type` = 'crypto';--> statement-breakpoint
CREATE TABLE `__kept_transfer_sides_converted` AS SELECT * FROM `transfer_sides_converted`;--> statement-breakpoint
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
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`transfer_id`) REFERENCES `transfers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_transfer_sides`("id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "transfer_id", "direction", "account_id", "description") SELECT "id", "created_at", "updated_at", "origin", "date", "original_amount", "original_currency", "transfer_id", "direction", "account_id", "description" FROM `transfer_sides`;--> statement-breakpoint
DROP TABLE `transfer_sides`;--> statement-breakpoint
ALTER TABLE `__new_transfer_sides` RENAME TO `transfer_sides`;--> statement-breakpoint
CREATE UNIQUE INDEX `transfer_sides_direction` ON `transfer_sides` (`transfer_id`,`direction`);--> statement-breakpoint
INSERT OR IGNORE INTO `transfer_sides_converted` SELECT * FROM `__kept_transfer_sides_converted`;--> statement-breakpoint
DROP TABLE `__kept_transfer_sides_converted`;--> statement-breakpoint
CREATE VIEW `transfer_sides_list` AS select "transfer_sides"."id", "transfer_sides"."created_at", "transfer_sides"."updated_at", "transfer_sides"."origin", "transfer_sides"."date", "transfer_sides"."original_amount", "transfer_sides"."original_currency", "transfer_sides"."transfer_id", "transfer_sides"."direction", "transfer_sides"."account_id", "transfer_sides"."description", "transfer_sides_converted"."currency", "transfer_sides_converted"."amount", "transfer_sides_converted"."rate_match" from "transfer_sides" inner join "transfer_sides_converted" on "transfer_sides_converted"."source_id" = "transfer_sides"."id";--> statement-breakpoint
CREATE VIEW `transfers_flat` AS select t.id, t.created_at, t.updated_at, t.origin, t.type, coalesce(o.date, i.date) as date, o.id as outgoing_id, o.account_id as from_account_id, o.date as sent_date, o.original_amount as sent_amount, o.original_currency as sent_currency, o.description as sent_description, i.id as incoming_id, i.account_id as to_account_id, i.date as received_date, i.original_amount as received_amount, i.original_currency as received_currency, i.description as received_description from transfers t left join transfer_sides o on o.transfer_id = t.id and o.direction = 'outgoing' left join transfer_sides i on i.transfer_id = t.id and i.direction = 'incoming';--> statement-breakpoint
CREATE VIEW `transfers_list` AS select t.id, t.created_at, t.updated_at, t.origin, t.type, coalesce(o.date, i.date) as date, o.id as outgoing_id, o.account_id as from_account_id, o.date as sent_date, o.original_amount as sent_amount, o.original_currency as sent_currency, o.description as sent_description, i.id as incoming_id, i.account_id as to_account_id, i.date as received_date, i.original_amount as received_amount, i.original_currency as received_currency, i.description as received_description, c.currency as currency, oc.amount as sent_converted, oc.rate_match as sent_rate_match, ic.amount as received_converted, ic.rate_match as received_rate_match from transfers t left join transfer_sides o on o.transfer_id = t.id and o.direction = 'outgoing' left join transfer_sides i on i.transfer_id = t.id and i.direction = 'incoming' join (select code as currency from currencies where "default" = 1) c left join transfer_sides_converted oc on oc.source_id = o.id and oc.currency = c.currency left join transfer_sides_converted ic on ic.source_id = i.id and ic.currency = c.currency;--> statement-breakpoint
DROP VIEW `taxes_list`;--> statement-breakpoint
DROP VIEW `commissions_list`;--> statement-breakpoint
CREATE VIEW `crypto_investments_list` AS select "crypto_investments"."id", "crypto_investments"."created_at", "crypto_investments"."updated_at", "crypto_investments"."origin", "crypto_investments"."date", "crypto_investments"."original_amount", "crypto_investments"."original_currency", "crypto_investments"."exchange_id", "crypto_investments"."asset_id", "crypto_investments"."operation", "crypto_investments"."quantity", "crypto_investments"."price", "crypto_investments"."description", "crypto_investments_converted"."currency", "crypto_investments_converted"."amount", "crypto_investments_converted"."rate_match", "crypto_investments_converted"."amount" / "crypto_investments"."quantity" as "converted_price" from "crypto_investments" inner join "crypto_investments_converted" on "crypto_investments_converted"."source_id" = "crypto_investments"."id";--> statement-breakpoint
CREATE VIEW `crypto_currencies_list` AS select c.id, c.created_at, c.updated_at, c.origin, c.code, c.name, coalesce((select round(sum(case when i.operation = 'buy' then i.quantity else -i.quantity end), 8) from crypto_investments i where i.asset_id = c.id), 0) as quantity from crypto_currencies c;--> statement-breakpoint
CREATE VIEW `taxes_list` AS select "taxes"."id", "taxes"."created_at", "taxes"."updated_at", "taxes"."origin", "taxes"."date", "taxes"."original_amount", "taxes"."original_currency", "taxes"."country", "taxes"."type", "taxes"."withheld", "taxes"."year", "taxes"."tax_year", "taxes"."account_id", "taxes"."external", "taxes"."description", "taxes"."refund_of_id", "taxes"."income_id", "taxes"."transfer_id", "taxes"."investment_id", "taxes"."crypto_investment_id", "taxes"."dividend_id", "taxes_converted"."currency", "taxes_converted"."amount", "taxes_converted"."rate_match" from "taxes" inner join "taxes_converted" on "taxes_converted"."source_id" = "taxes"."id";--> statement-breakpoint
CREATE VIEW `commissions_list` AS select "commissions"."id", "commissions"."created_at", "commissions"."updated_at", "commissions"."origin", "commissions"."date", "commissions"."original_amount", "commissions"."original_currency", "commissions"."type", "commissions"."investment", "commissions"."withheld", "commissions"."institution_id", "commissions"."account_id", "commissions"."external", "commissions"."description", "commissions"."refund_of_id", "commissions"."income_id", "commissions"."transfer_id", "commissions"."investment_id", "commissions"."crypto_investment_id", "commissions"."dividend_id", "commissions_converted"."currency", "commissions_converted"."amount", "commissions_converted"."rate_match" from "commissions" inner join "commissions_converted" on "commissions_converted"."source_id" = "commissions"."id";