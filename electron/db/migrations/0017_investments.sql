CREATE TABLE `investments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`broker_id` integer NOT NULL,
	`stock_id` integer NOT NULL,
	`operation` text NOT NULL,
	`quantity` real NOT NULL,
	`price` real NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`broker_id`) REFERENCES `institutions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`stock_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `investments_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `investments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `investments_converted_currency_pair_date` ON `investments_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `investments_converted_source_currency` ON `investments_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE VIEW `investments_list` AS select "investments"."id", "investments"."created_at", "investments"."updated_at", "investments"."origin", "investments"."date", "investments"."original_amount", "investments"."original_currency", "investments"."broker_id", "investments"."stock_id", "investments"."operation", "investments"."quantity", "investments"."price", "investments"."description", "stocks"."asset_class", "investments_converted"."currency", "investments_converted"."amount", "investments_converted"."rate_match", "investments_converted"."amount" / "investments"."quantity" as "converted_price" from "investments" inner join "investments_converted" on "investments_converted"."source_id" = "investments"."id" inner join "stocks" on "stocks"."id" = "investments"."stock_id";