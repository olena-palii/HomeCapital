ALTER TABLE `approvals` ADD `source` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `approvals` DROP COLUMN `batch`;