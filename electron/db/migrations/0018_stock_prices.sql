CREATE TABLE `stock_prices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`stock_id` integer NOT NULL,
	`date` text NOT NULL,
	`close` real NOT NULL,
	FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_prices_stock_date` ON `stock_prices` (`stock_id`,`date`);--> statement-breakpoint
CREATE TABLE `stock_price_syncs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`stock_id` integer NOT NULL,
	`synced_from` text NOT NULL,
	`synced_to` text NOT NULL,
	FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stock_price_syncs_stock_from` ON `stock_price_syncs` (`stock_id`,`synced_from`);--> statement-breakpoint
ALTER TABLE `stocks` ADD `status` text DEFAULT 'ok' NOT NULL;