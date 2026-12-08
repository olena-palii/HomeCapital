CREATE TABLE `rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`name` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`level` text DEFAULT 'suggestion' NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rules_name` ON `rules` (lower("name"));--> statement-breakpoint
CREATE TABLE `rule_conditions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`rule_id` integer NOT NULL,
	`position` integer NOT NULL,
	`field` text NOT NULL,
	`operator` text NOT NULL,
	`values` text NOT NULL,
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rule_conditions_position` ON `rule_conditions` (`rule_id`,`position`);--> statement-breakpoint
CREATE TABLE `rule_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`rule_id` integer NOT NULL,
	`position` integer NOT NULL,
	`action` text NOT NULL,
	`table` text,
	`category_id` integer,
	`income_category_id` integer,
	`tax_type` text,
	`tax_base` text,
	`commission_type` text,
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`income_category_id`) REFERENCES `income_categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rule_results_position` ON `rule_results` (`rule_id`,`position`);--> statement-breakpoint
CREATE TABLE `proposal_candidates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer,
	`origin` text DEFAULT 'manual' NOT NULL,
	`transaction_id` integer NOT NULL,
	`rule_id` integer NOT NULL,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rule_id`) REFERENCES `rules`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `proposal_candidates_rule` ON `proposal_candidates` (`rule_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `proposal_candidates_pair` ON `proposal_candidates` (`transaction_id`,`rule_id`);--> statement-breakpoint
DROP VIEW `transactions_list`;--> statement-breakpoint
CREATE VIEW `rule_result_labels` AS select x.id, x.rule_id, x.position, x.action, x."table", x.category_id, x.income_category_id, x.tax_type, x.tax_base, x.commission_type, case when x.action = 'ignore' then 'Ignore' when x."table" = 'expenses' then 'Expense · ' || coalesce(cat.name, '') when x."table" = 'incomes' then 'Income · ' || coalesce(ic.name, '') when x."table" = 'taxes' then 'Tax · ' || x.tax_type || ', ' || x.tax_base when x."table" = 'commissions' then 'Commission · ' || x.commission_type else 'Dividend' end as label, x.action || '|' || coalesce(x."table", '') || '|' || coalesce(x.category_id, '') || '|' || coalesce(x.income_category_id, '') || '|' || coalesce(x.tax_type, '') || '|' || coalesce(x.tax_base, '') || '|' || coalesce(x.commission_type, '') as key, coalesce(x."table", x.action) as kind from rule_results x left join categories cat on cat.id = x.category_id left join income_categories ic on ic.id = x.income_category_id;--> statement-breakpoint
CREATE VIEW `rules_list` AS select r.*, case when r.enabled then coalesce(k.pending, 0) else 0 end as pending, case when r.enabled then coalesce(k.conflicts, 0) else 0 end as conflicts from rules_with_conditions r left join (select pc.rule_id, count(*) as pending, sum(p.results > p.fewest) as conflicts from counting_candidates pc join transaction_proposals p on p.transaction_id = pc.transaction_id group by pc.rule_id) k on k.rule_id = r.id;--> statement-breakpoint
CREATE VIEW `rules_with_conditions` AS select r.id, r.created_at, r.updated_at, r.origin, r.name, r.enabled, case when (select count(*) from rule_results where rule_id = r.id) > 1 then 'choice' else r.level end as level, r.priority, (select json_group_array(json_object('field', c.field, 'operator', c.operator, 'values', json(c."values"))) from (select * from rule_conditions where rule_id = r.id order by position) c) as conditions, (select json_group_array(json_object('action', l.action, 'table', l."table", 'category_id', l.category_id, 'income_category_id', l.income_category_id, 'tax_type', l.tax_type, 'tax_base', l.tax_base, 'commission_type', l.commission_type, 'label', l.label, 'key', l.key)) from (select * from rule_result_labels where rule_id = r.id order by position) l) as results, (select case when count(*) > 1 then count(*) || ' options' else min(label) end from rule_result_labels where rule_id = r.id) as result, (select group_concat(case when c.field = 'institution' then coalesce(i.name, '') when c.field = 'account' then coalesce(a.name, '') else v.value end, ' ') from rule_conditions c join json_each(c."values") v left join institutions i on c.field = 'institution' and i.id = v.value left join accounts a on c.field = 'account' and a.id = v.value where c.rule_id = r.id) as condition_values from rules r;--> statement-breakpoint
CREATE VIEW `counting_candidates` AS select pc.id, pc.transaction_id, pc.rule_id from proposal_candidates pc join rules r on r.id = pc.rule_id and r.enabled = 1 where r.priority = (select max(o.priority) from proposal_candidates c join rules o on o.id = c.rule_id and o.enabled = 1 where c.transaction_id = pc.transaction_id);--> statement-breakpoint
CREATE VIEW `transaction_proposal_kinds` AS select min(pc.id) as id, pc.transaction_id, coalesce(x."table", x.action) as kind from counting_candidates pc join rule_results x on x.rule_id = pc.rule_id join transactions t on t.id = pc.transaction_id and t.ignored_at is null where not exists (select 1 from transaction_records tr where tr.transaction_id = pc.transaction_id) group by pc.transaction_id, kind;--> statement-breakpoint
CREATE VIEW `transaction_proposals` AS select pc.transaction_id, count(distinct l.key) as results, min((select count(*) from rule_results x where x.rule_id = pc.rule_id)) as fewest, max(r.level = 'sure') as sure, min(l.action) as action, min(l."table") as "table", min(l.label) as result from counting_candidates pc join rules r on r.id = pc.rule_id join rule_result_labels l on l.rule_id = pc.rule_id join transactions t on t.id = pc.transaction_id and t.ignored_at is null where not exists (select 1 from transaction_records tr where tr.transaction_id = pc.transaction_id) group by pc.transaction_id;--> statement-breakpoint
CREATE VIEW `transactions_list` AS select t.*, coalesce(r.records, 0) as records, coalesce(r.linked_amount, 0) as linked_amount, case when t.ignored_at is not null then 'ignored' when r.records > 0 and round(r.linked_amount, 2) = round(t.original_amount, 2) then 'approved' else 'pending' end as status, coalesce(t.ignored_at, r.status_at) as status_at, c.currency as currency, tc.amount as amount, tc.rate_match as rate_match, i.id as institution_id, i.name as institution_name, i.kind as institution_kind, a.name as account_name, a.account_number as account_number, a.iban as iban, a.currency as account_currency, a.status as account_status, case when p.results = 1 then p.action end as proposal_action, case when p.results = 1 then p."table" end as proposal_table, case when p.results = 1 then p.result when p.results > p.fewest then 'Several matches' when p.results > 1 then p.results || ' options' end as proposal_label, case when t.ignored_at is not null or coalesce(r.records, 0) > 0 then null when p.results is null then 'unmatched' when p.results > p.fewest then 'conflict' when p.results > 1 then 'choice' when p.sure then 'sure' else 'suggestion' end as proposal_level from transactions t join accounts a on a.id = t.account_id join institutions i on i.id = a.institution_id join (select code as currency from currencies where "default" = 1) c left join transactions_converted tc on tc.source_id = t.id and tc.currency = c.currency left join (select transaction_id, count(*) as records, sum(adds) as linked_amount, max(created_at) as status_at from transaction_records group by transaction_id) r on r.transaction_id = t.id left join transaction_proposals p on p.transaction_id = t.id;