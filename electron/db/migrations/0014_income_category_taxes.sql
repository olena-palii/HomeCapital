CREATE TABLE `income_category_taxes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`category_id` integer NOT NULL,
	`year` integer NOT NULL,
	`tax_rate` real NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `income_categories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `income_category_taxes_category_year` ON `income_category_taxes` (`category_id`,`year`);--> statement-breakpoint
ALTER TABLE `income_categories` DROP COLUMN `tax_rate`;