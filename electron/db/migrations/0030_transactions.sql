CREATE TABLE `statements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`account_id` integer NOT NULL,
	`file_name` text NOT NULL,
	`period_from` text NOT NULL,
	`period_to` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "statements_period" CHECK("statements"."period_to" >= "statements"."period_from")
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`account_id` integer NOT NULL,
	`time` text,
	`bank_description` text,
	`bank_transaction_id` text,
	`bank_variable_symbol` text,
	`bank_constant_symbol` text,
	`bank_specific_symbol` text,
	`bank_reference` text,
	`bank_status` text,
	`bank_direction` text,
	`bank_transaction_type` text,
	`bank_counterparty` text,
	`bank_counterparty_account` text,
	`bank_original_amount` real,
	`bank_original_currency` text,
	`bank_exchange_rate` real,
	`bank_balance_after` real,
	`bank_category` text,
	`bank_commission_amount` real,
	`bank_commission_currency` text,
	`bank_commission_type` text,
	`bank_commission_description` text,
	`bank_counterparty_amount` real,
	`bank_counterparty_currency` text,
	`bank_external_commission` text,
	`bank_asset` text,
	`bank_quantity` real,
	`bank_price` real,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "transactions_bank_original" CHECK(("transactions"."bank_original_amount" is null) = ("transactions"."bank_original_currency" is null)),
	CONSTRAINT "transactions_bank_counterparty" CHECK(("transactions"."bank_counterparty_amount" is null) = ("transactions"."bank_counterparty_currency" is null)),
	CONSTRAINT "transactions_bank_commission" CHECK("transactions"."bank_commission_currency" is null or "transactions"."bank_commission_amount" is not null)
);
--> statement-breakpoint
CREATE INDEX `transactions_account_bank_id` ON `transactions` (`account_id`,`bank_transaction_id`);--> statement-breakpoint
CREATE INDEX `transactions_account_date` ON `transactions` (`account_id`,`date`);--> statement-breakpoint
CREATE TABLE `transactions_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `transactions_converted_currency_pair_date` ON `transactions_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_converted_source_currency` ON `transactions_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE VIEW `transactions_list` AS select t.*, c.currency as currency, tc.amount as amount, tc.rate_match as rate_match, i.id as institution_id, i.name as institution_name, i.kind as institution_kind, a.name as account_name, a.type as account_type, a.last_four as last_four, a.currency as account_currency, a.status as account_status from transactions t join accounts a on a.id = t.account_id join institutions i on i.id = a.institution_id join (select code as currency from currencies where "default" = 1) c left join transactions_converted tc on tc.source_id = t.id and tc.currency = c.currency;