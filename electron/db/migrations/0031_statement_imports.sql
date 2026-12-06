CREATE TABLE `statement_imports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`file_name` text NOT NULL,
	`institution_id` integer NOT NULL,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
DROP TABLE `statements`;--> statement-breakpoint
CREATE TABLE `statements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`import_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`period_from` text NOT NULL,
	`period_to` text NOT NULL,
	FOREIGN KEY (`import_id`) REFERENCES `statement_imports`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "statements_period" CHECK("statements"."period_to" >= "statements"."period_from")
);
--> statement-breakpoint
CREATE TABLE `statement_transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`statement_id` integer NOT NULL,
	`transaction_id` integer NOT NULL,
	`operation` text NOT NULL,
	`changes` text,
	FOREIGN KEY (`statement_id`) REFERENCES `statements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `statement_transactions_transaction` ON `statement_transactions` (`transaction_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `statement_transactions_statement_transaction` ON `statement_transactions` (`statement_id`,`transaction_id`);--> statement-breakpoint
CREATE VIEW `statement_imports_list` AS select si.id, si.created_at, si.updated_at, si.origin, si.created_at as imported_at, si.file_name, si.institution_id, i.name as institution_name, (select count(distinct s.account_id) from statements s where s.import_id = si.id) as accounts, (select case when count(distinct s.account_id) = 1 then min(s.account_id) end from statements s where s.import_id = si.id) as one_account_id, (select min(s.period_from) from statements s where s.import_id = si.id) as period_from, (select max(s.period_to) from statements s where s.import_id = si.id) as period_to, (select count(*) from statement_transactions st join statements s on s.id = st.statement_id where s.import_id = si.id and st.operation = 'created') as created, (select count(*) from statement_transactions st join statements s on s.id = st.statement_id where s.import_id = si.id and st.operation = 'updated') as updated, (select count(*) from statement_transactions st join statements s on s.id = st.statement_id where s.import_id = si.id and st.operation = 'changed') as changed from statement_imports si join institutions i on i.id = si.institution_id;