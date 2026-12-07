CREATE TABLE `cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`account_id` integer NOT NULL,
	`name` text NOT NULL,
	`currency` text,
	`last_four` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
DROP VIEW `balances_list`;--> statement-breakpoint
DROP VIEW `transactions_list`;--> statement-breakpoint
DROP TABLE `account_identifiers`;--> statement-breakpoint
ALTER TABLE `accounts` ADD `account_number` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `iban` text;--> statement-breakpoint
ALTER TABLE `accounts` DROP COLUMN `type`;--> statement-breakpoint
ALTER TABLE `accounts` DROP COLUMN `last_four`;--> statement-breakpoint
ALTER TABLE `statement_formats` ADD `card_id` integer REFERENCES cards(id) ON DELETE set null;--> statement-breakpoint
CREATE VIEW `balances_list` AS select "balances"."id", "balances"."created_at", "balances"."updated_at", "balances"."origin", "balances"."date", "balances"."original_amount", "balances"."original_currency", "balances"."account_id", "balances"."description", "balances_converted"."currency", "balances_converted"."amount", "balances_converted"."rate_match", "institutions"."id" as "institution_id", "institutions"."name" as "institution_name", "institutions"."kind" as "institution_kind", "accounts"."name" as "account_name", "accounts"."account_number" as "account_number", "accounts"."iban" as "iban", "accounts"."currency" as "account_currency", "accounts"."status" as "account_status" from "balances" inner join "balances_converted" on "balances_converted"."source_id" = "balances"."id" inner join "accounts" on "accounts"."id" = "balances"."account_id" inner join "institutions" on "institutions"."id" = "accounts"."institution_id";--> statement-breakpoint
CREATE VIEW `transactions_list` AS select t.*, coalesce(r.records, 0) as records, coalesce(r.linked_amount, 0) as linked_amount, case when t.ignored_at is not null then 'ignored' when r.records > 0 and round(r.linked_amount, 2) = round(t.original_amount, 2) then 'approved' else 'pending' end as status, coalesce(t.ignored_at, r.status_at) as status_at, c.currency as currency, tc.amount as amount, tc.rate_match as rate_match, i.id as institution_id, i.name as institution_name, i.kind as institution_kind, a.name as account_name, a.account_number as account_number, a.iban as iban, a.currency as account_currency, a.status as account_status from transactions t join accounts a on a.id = t.account_id join institutions i on i.id = a.institution_id join (select code as currency from currencies where "default" = 1) c left join transactions_converted tc on tc.source_id = t.id and tc.currency = c.currency left join (select transaction_id, count(*) as records, sum(adds) as linked_amount, max(created_at) as status_at from transaction_records group by transaction_id) r on r.transaction_id = t.id;