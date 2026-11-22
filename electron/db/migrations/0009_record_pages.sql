CREATE TABLE `brokers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brokers_code_unique` ON `brokers` (`code`);--> statement-breakpoint
CREATE TABLE `countries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `countries_code_unique` ON `countries` (`code`);--> statement-breakpoint
CREATE TABLE `income_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`name` text NOT NULL,
	`color` text DEFAULT '#2563eb' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `income_categories_name_unique` ON `income_categories` (`name`);--> statement-breakpoint
CREATE TABLE `incomes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`category_id` integer NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `income_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `incomes_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `incomes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `incomes_converted_currency_pair_date` ON `incomes_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `incomes_converted_source_currency` ON `incomes_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE TABLE `dividends` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`broker` text NOT NULL,
	`stock` text NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`broker`) REFERENCES `brokers`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `dividends_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `dividends`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dividends_converted_currency_pair_date` ON `dividends_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `dividends_converted_source_currency` ON `dividends_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE TABLE `taxes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`country` text,
	`type` text DEFAULT 'other' NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`country`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `taxes_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `taxes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `taxes_converted_currency_pair_date` ON `taxes_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `taxes_converted_source_currency` ON `taxes_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE TABLE `commissions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `commissions_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `commissions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `commissions_converted_currency_pair_date` ON `commissions_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `commissions_converted_source_currency` ON `commissions_converted` (`source_id`,`currency`);--> statement-breakpoint
CREATE TABLE `balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`name` text NOT NULL,
	`cash` integer DEFAULT false NOT NULL,
	`description` text,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `balances_converted` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`date` text NOT NULL,
	`original_amount` real NOT NULL,
	`original_currency` text NOT NULL,
	`currency` text NOT NULL,
	`amount` real,
	`rate_match` text NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `balances`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`original_currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`currency`) REFERENCES `currencies`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `balances_converted_currency_pair_date` ON `balances_converted` (`currency`,`original_currency`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `balances_converted_source_currency` ON `balances_converted` (`source_id`,`currency`);--> statement-breakpoint
ALTER TABLE `categories` DROP COLUMN `type`;--> statement-breakpoint
CREATE VIEW `incomes_list` AS select "incomes"."id", "incomes"."created_at", "incomes"."updated_at", "incomes"."origin", "incomes"."date", "incomes"."original_amount", "incomes"."original_currency", "incomes"."category_id", "incomes"."description", "incomes_converted"."currency", "incomes_converted"."amount", "incomes_converted"."rate_match" from "incomes" inner join "incomes_converted" on "incomes_converted"."source_id" = "incomes"."id";--> statement-breakpoint
CREATE VIEW `dividends_list` AS select "dividends"."id", "dividends"."created_at", "dividends"."updated_at", "dividends"."origin", "dividends"."date", "dividends"."original_amount", "dividends"."original_currency", "dividends"."broker", "dividends"."stock", "dividends"."description", "dividends_converted"."currency", "dividends_converted"."amount", "dividends_converted"."rate_match" from "dividends" inner join "dividends_converted" on "dividends_converted"."source_id" = "dividends"."id";--> statement-breakpoint
CREATE VIEW `taxes_list` AS select "taxes"."id", "taxes"."created_at", "taxes"."updated_at", "taxes"."origin", "taxes"."date", "taxes"."original_amount", "taxes"."original_currency", "taxes"."country", "taxes"."type", "taxes"."description", "taxes_converted"."currency", "taxes_converted"."amount", "taxes_converted"."rate_match" from "taxes" inner join "taxes_converted" on "taxes_converted"."source_id" = "taxes"."id";--> statement-breakpoint
CREATE VIEW `commissions_list` AS select "commissions"."id", "commissions"."created_at", "commissions"."updated_at", "commissions"."origin", "commissions"."date", "commissions"."original_amount", "commissions"."original_currency", "commissions"."type", "commissions"."description", "commissions_converted"."currency", "commissions_converted"."amount", "commissions_converted"."rate_match" from "commissions" inner join "commissions_converted" on "commissions_converted"."source_id" = "commissions"."id";--> statement-breakpoint
CREATE VIEW `balances_list` AS select "balances"."id", "balances"."created_at", "balances"."updated_at", "balances"."origin", "balances"."date", "balances"."original_amount", "balances"."original_currency", "balances"."name", "balances"."cash", "balances"."description", "balances_converted"."currency", "balances_converted"."amount", "balances_converted"."rate_match" from "balances" inner join "balances_converted" on "balances_converted"."source_id" = "balances"."id";--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AD', 'Andorra', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AE', 'United Arab Emirates', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AF', 'Afghanistan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AG', 'Antigua & Barbuda', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AI', 'Anguilla', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AL', 'Albania', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AM', 'Armenia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AO', 'Angola', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AQ', 'Antarctica', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AR', 'Argentina', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AS', 'American Samoa', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AT', 'Austria', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AU', 'Australia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AW', 'Aruba', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AX', 'Åland Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('AZ', 'Azerbaijan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BA', 'Bosnia & Herzegovina', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BB', 'Barbados', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BD', 'Bangladesh', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BE', 'Belgium', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BF', 'Burkina Faso', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BG', 'Bulgaria', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BH', 'Bahrain', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BI', 'Burundi', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BJ', 'Benin', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BL', 'St. Barthélemy', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BM', 'Bermuda', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BN', 'Brunei', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BO', 'Bolivia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BQ', 'Caribbean Netherlands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BR', 'Brazil', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BS', 'Bahamas', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BT', 'Bhutan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BV', 'Bouvet Island', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BW', 'Botswana', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BY', 'Belarus', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('BZ', 'Belize', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CA', 'Canada', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CC', 'Cocos (Keeling) Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CD', 'Congo - Kinshasa', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CF', 'Central African Republic', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CG', 'Congo - Brazzaville', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CH', 'Switzerland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CI', 'Côte d’Ivoire', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CK', 'Cook Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CL', 'Chile', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CM', 'Cameroon', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CN', 'China', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CO', 'Colombia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CR', 'Costa Rica', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CU', 'Cuba', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CV', 'Cape Verde', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CW', 'Curaçao', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CX', 'Christmas Island', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CY', 'Cyprus', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('CZ', 'Czechia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DE', 'Germany', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DJ', 'Djibouti', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DK', 'Denmark', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DM', 'Dominica', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DO', 'Dominican Republic', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('DZ', 'Algeria', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('EC', 'Ecuador', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('EE', 'Estonia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('EG', 'Egypt', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('EH', 'Western Sahara', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ER', 'Eritrea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ES', 'Spain', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ET', 'Ethiopia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FI', 'Finland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FJ', 'Fiji', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FK', 'Falkland Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FM', 'Micronesia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FO', 'Faroe Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('FR', 'France', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GA', 'Gabon', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GB', 'United Kingdom', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GD', 'Grenada', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GE', 'Georgia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GF', 'French Guiana', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GG', 'Guernsey', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GH', 'Ghana', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GI', 'Gibraltar', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GL', 'Greenland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GM', 'Gambia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GN', 'Guinea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GP', 'Guadeloupe', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GQ', 'Equatorial Guinea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GR', 'Greece', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GS', 'South Georgia & South Sandwich Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GT', 'Guatemala', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GU', 'Guam', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GW', 'Guinea-Bissau', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('GY', 'Guyana', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HK', 'Hong Kong SAR China', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HM', 'Heard & McDonald Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HN', 'Honduras', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HR', 'Croatia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HT', 'Haiti', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('HU', 'Hungary', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ID', 'Indonesia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IE', 'Ireland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IL', 'Israel', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IM', 'Isle of Man', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IN', 'India', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IO', 'British Indian Ocean Territory', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IQ', 'Iraq', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IR', 'Iran', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IS', 'Iceland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('IT', 'Italy', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('JE', 'Jersey', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('JM', 'Jamaica', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('JO', 'Jordan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('JP', 'Japan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KE', 'Kenya', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KG', 'Kyrgyzstan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KH', 'Cambodia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KI', 'Kiribati', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KM', 'Comoros', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KN', 'St. Kitts & Nevis', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KP', 'North Korea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KR', 'South Korea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KW', 'Kuwait', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KY', 'Cayman Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('KZ', 'Kazakhstan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LA', 'Laos', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LB', 'Lebanon', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LC', 'St. Lucia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LI', 'Liechtenstein', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LK', 'Sri Lanka', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LR', 'Liberia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LS', 'Lesotho', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LT', 'Lithuania', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LU', 'Luxembourg', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LV', 'Latvia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('LY', 'Libya', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MA', 'Morocco', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MC', 'Monaco', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MD', 'Moldova', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ME', 'Montenegro', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MF', 'St. Martin', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MG', 'Madagascar', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MH', 'Marshall Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MK', 'North Macedonia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ML', 'Mali', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MM', 'Myanmar (Burma)', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MN', 'Mongolia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MO', 'Macao SAR China', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MP', 'Northern Mariana Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MQ', 'Martinique', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MR', 'Mauritania', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MS', 'Montserrat', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MT', 'Malta', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MU', 'Mauritius', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MV', 'Maldives', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MW', 'Malawi', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MX', 'Mexico', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MY', 'Malaysia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('MZ', 'Mozambique', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NA', 'Namibia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NC', 'New Caledonia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NE', 'Niger', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NF', 'Norfolk Island', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NG', 'Nigeria', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NI', 'Nicaragua', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NL', 'Netherlands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NO', 'Norway', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NP', 'Nepal', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NR', 'Nauru', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NU', 'Niue', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('NZ', 'New Zealand', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('OM', 'Oman', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PA', 'Panama', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PE', 'Peru', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PF', 'French Polynesia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PG', 'Papua New Guinea', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PH', 'Philippines', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PK', 'Pakistan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PL', 'Poland', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PM', 'St. Pierre & Miquelon', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PN', 'Pitcairn Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PR', 'Puerto Rico', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PS', 'Palestinian Territories', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PT', 'Portugal', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PW', 'Palau', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('PY', 'Paraguay', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('QA', 'Qatar', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('RE', 'Réunion', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('RO', 'Romania', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('RS', 'Serbia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('RU', 'Russia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('RW', 'Rwanda', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SA', 'Saudi Arabia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SB', 'Solomon Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SC', 'Seychelles', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SD', 'Sudan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SE', 'Sweden', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SG', 'Singapore', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SH', 'St. Helena', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SI', 'Slovenia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SJ', 'Svalbard & Jan Mayen', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SK', 'Slovakia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SL', 'Sierra Leone', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SM', 'San Marino', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SN', 'Senegal', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SO', 'Somalia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SR', 'Suriname', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SS', 'South Sudan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ST', 'São Tomé & Príncipe', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SV', 'El Salvador', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SX', 'Sint Maarten', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SY', 'Syria', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('SZ', 'Eswatini', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TC', 'Turks & Caicos Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TD', 'Chad', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TF', 'French Southern Territories', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TG', 'Togo', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TH', 'Thailand', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TJ', 'Tajikistan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TK', 'Tokelau', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TL', 'Timor-Leste', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TM', 'Turkmenistan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TN', 'Tunisia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TO', 'Tonga', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TR', 'Türkiye', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TT', 'Trinidad & Tobago', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TV', 'Tuvalu', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TW', 'Taiwan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('TZ', 'Tanzania', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('UA', 'Ukraine', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('UG', 'Uganda', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('UM', 'U.S. Outlying Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('US', 'United States', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('UY', 'Uruguay', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('UZ', 'Uzbekistan', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VA', 'Vatican City', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VC', 'St. Vincent & Grenadines', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VE', 'Venezuela', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VG', 'British Virgin Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VI', 'U.S. Virgin Islands', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VN', 'Vietnam', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('VU', 'Vanuatu', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('WF', 'Wallis & Futuna', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('WS', 'Samoa', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('YE', 'Yemen', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('YT', 'Mayotte', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ZA', 'South Africa', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ZM', 'Zambia', 'preloaded');
--> statement-breakpoint
INSERT INTO `countries` (`code`, `name`, `origin`) VALUES ('ZW', 'Zimbabwe', 'preloaded');
--> statement-breakpoint
INSERT INTO `brokers` (`code`, `name`, `origin`) VALUES ('IBKR', 'Interactive Brokers', 'preloaded');
--> statement-breakpoint
INSERT INTO `income_categories` (`id`, `name`, `color`, `origin`) VALUES (0, 'Unknown', '#d1d5db', 'preloaded');
