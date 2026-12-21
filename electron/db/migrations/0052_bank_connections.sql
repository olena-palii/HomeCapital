CREATE TABLE `bank_connection_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`connection_id` integer NOT NULL,
	`provider_account_id` text NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`currency` text,
	`iban` text,
	`last_fours` text NOT NULL,
	`account_id` integer,
	`sync_from` text NOT NULL,
	`synced_to` integer,
	FOREIGN KEY (`connection_id`) REFERENCES `bank_connections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `bank_connection_accounts_account_id` ON `bank_connection_accounts` (`account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bank_connection_accounts_connection_provider_account` ON `bank_connection_accounts` (`connection_id`,`provider_account_id`);--> statement-breakpoint
CREATE TABLE `bank_connections` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`provider` text NOT NULL,
	`institution_id` integer NOT NULL,
	`secret_key` text NOT NULL,
	`client_name` text NOT NULL,
	`last_sync_at` integer,
	`last_sync_written` integer,
	`problem_kind` text,
	`retry_at` integer,
	FOREIGN KEY (`institution_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_connections_secret_key_unique` ON `bank_connections` (`secret_key`);