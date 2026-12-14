CREATE TABLE `approval_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`approval_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	`record_key` integer,
	`rules` text NOT NULL,
	`written_at` integer,
	FOREIGN KEY (`approval_id`) REFERENCES `approvals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `approval_items_approval` ON `approval_items` (`approval_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `approval_items_transaction` ON `approval_items` (`transaction_id`);--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`batch` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expenses_refund_of` ON `expenses` (`refund_of_id`) WHERE "expenses"."refund_of_id" is not null;--> statement-breakpoint
CREATE INDEX `taxes_income` ON `taxes` (`income_id`) WHERE "taxes"."income_id" is not null;--> statement-breakpoint
CREATE INDEX `taxes_transfer` ON `taxes` (`transfer_id`) WHERE "taxes"."transfer_id" is not null;--> statement-breakpoint
CREATE INDEX `taxes_investment` ON `taxes` (`investment_id`) WHERE "taxes"."investment_id" is not null;--> statement-breakpoint
CREATE INDEX `taxes_crypto_investment` ON `taxes` (`crypto_investment_id`) WHERE "taxes"."crypto_investment_id" is not null;--> statement-breakpoint
CREATE INDEX `taxes_dividend` ON `taxes` (`dividend_id`) WHERE "taxes"."dividend_id" is not null;--> statement-breakpoint
CREATE INDEX `commissions_income` ON `commissions` (`income_id`) WHERE "commissions"."income_id" is not null;--> statement-breakpoint
CREATE INDEX `commissions_transfer` ON `commissions` (`transfer_id`) WHERE "commissions"."transfer_id" is not null;--> statement-breakpoint
CREATE INDEX `commissions_investment` ON `commissions` (`investment_id`) WHERE "commissions"."investment_id" is not null;--> statement-breakpoint
CREATE INDEX `commissions_crypto_investment` ON `commissions` (`crypto_investment_id`) WHERE "commissions"."crypto_investment_id" is not null;--> statement-breakpoint
CREATE INDEX `commissions_dividend` ON `commissions` (`dividend_id`) WHERE "commissions"."dividend_id" is not null;--> statement-breakpoint
DROP VIEW `transaction_records`;--> statement-breakpoint
CREATE VIEW `transaction_records` AS select id * 8 + 1 as id, transaction_id, 'expenses' as "table", id as record_id, null as direction, original_amount, -original_amount as adds, description, created_at, updated_at from expenses where transaction_id is not null union all select id * 8 + 2 as id, transaction_id, 'incomes' as "table", id as record_id, null as direction, original_amount, +original_amount as adds, description, created_at, updated_at from incomes where transaction_id is not null union all select id * 8 + 3 as id, transaction_id, 'taxes' as "table", id as record_id, null as direction, original_amount, -original_amount as adds, description, created_at, updated_at from taxes where transaction_id is not null union all select id * 8 + 4 as id, transaction_id, 'commissions' as "table", id as record_id, null as direction, original_amount, -original_amount as adds, description, created_at, updated_at from commissions where transaction_id is not null union all select id * 8 + 5 as id, transaction_id, 'dividends' as "table", id as record_id, null as direction, original_amount, +original_amount as adds, description, created_at, updated_at from dividends where transaction_id is not null union all select s.id * 8 + 6 as id, s.transaction_id, 'transfers' as "table", s.transfer_id as record_id, s.direction, s.original_amount, case when s.direction = 'outgoing' then -s.original_amount else s.original_amount end as adds, s.description, s.created_at, nullif(max(coalesce(s.updated_at, 0), coalesce(x.updated_at, 0)), 0) as updated_at from transfer_sides s left join transfers x on x.id = s.transfer_id where s.transaction_id is not null union all select id * 8 + 7 as id, transaction_id, 'investments' as "table", id as record_id, null as direction, original_amount, case when operation = 'buy' then -original_amount else original_amount end as adds, description, created_at, updated_at from investments where transaction_id is not null union all select id * 8 + 8 as id, transaction_id, 'crypto_investments' as "table", id as record_id, null as direction, original_amount, case when operation = 'buy' then -original_amount else original_amount end as adds, description, created_at, updated_at from crypto_investments where transaction_id is not null;