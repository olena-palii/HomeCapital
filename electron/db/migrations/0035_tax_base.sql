ALTER TABLE `taxes` ADD `base` text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
UPDATE `taxes` SET `base` = CASE
	WHEN `income_id` IS NOT NULL THEN 'incomes'
	WHEN `dividend_id` IS NOT NULL THEN 'dividends'
	WHEN `investment_id` IS NOT NULL OR `crypto_investment_id` IS NOT NULL THEN 'investments'
	ELSE 'unknown'
END;--> statement-breakpoint
DROP VIEW `taxes_list`;--> statement-breakpoint
CREATE VIEW `taxes_list` AS select "taxes"."id", "taxes"."created_at", "taxes"."updated_at", "taxes"."origin", "taxes"."date", "taxes"."original_amount", "taxes"."original_currency", "taxes"."country", "taxes"."type", "taxes"."base", "taxes"."withheld", "taxes"."year", "taxes"."tax_year", "taxes"."account_id", "taxes"."external", "taxes"."description", "taxes"."transaction_id", "taxes"."refund_of_id", "taxes"."income_id", "taxes"."transfer_id", "taxes"."investment_id", "taxes"."crypto_investment_id", "taxes"."dividend_id", "taxes_converted"."currency", "taxes_converted"."amount", "taxes_converted"."rate_match" from "taxes" inner join "taxes_converted" on "taxes_converted"."source_id" = "taxes"."id";