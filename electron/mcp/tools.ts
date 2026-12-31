import type { DrizzleDB } from '@db';
import { errorNameNotFound, isCalculatedField } from '@services';
import type { LinkedRecord, Result, Services } from '@services';
import { AMOUNTS_NOTE, CATALOG, MAX_PAGE_SIZE, REPORTS, TABLES, UPDATE_FIELDS, inputOf } from './catalog';
import type { TableKey, ToolAnswer, ToolArgs, ToolName, UpdatedTable } from './catalog';
import { FORMATS_GUIDE, RULES_GUIDE } from './file-guide';
import { inCopy } from './sandbox';
import { AREA_TITLES } from './settings';
import type { McpArea, McpSettings } from './settings';
import { accountOf, importArguments, readStatement, statementFile, withoutTransactions } from './statement-file';
import type { ImportChoices, ReadStatement, StatementFileInput } from './statement-file';

export type McpDeps = {
  services: () => Services;
  db: () => DrizzleDB;
  settings: McpSettings;
  demoOpen: () => boolean;
  version: string;
  now: () => Date;
  onWritten: () => void;
};

type Need = [McpArea, 'read' | 'write'];

type VersionKind = 'rules' | 'statement_formats';

const AREA_OF_KIND: Record<VersionKind, McpArea> = { rules: 'rules', statement_formats: 'formats' };

const KEPT_NOTE = 'kept: linked refunds follow the values of their original. Update the original to change them.';

const areaOfTable = (table: string): McpArea => (table in UPDATE_FIELDS ? 'records' : 'tables');

const FIRST_ROWS = 5;

const PENDING_NOTE = 'Not approved. Proposal: proposal_* columns of read_table transactions.';

const LISTED_TRANSACTIONS = 200;

const NEEDS: Record<ToolName, Need[]> = {
  get_status: [],
  list_tables: [],
  read_table: [],
  get_report: [['reports', 'read']],
  export_rules: [['rules', 'read']],
  preview_classification: [
    ['rules', 'read'],
    ['tables', 'read'],
  ],
  import_rules: [['rules', 'write']],
  export_statement_formats: [['formats', 'read']],
  preview_statement_format: [['formats', 'read']],
  preview_statement_import: [
    ['formats', 'read'],
    ['tables', 'read'],
  ],
  import_statement_formats: [['formats', 'write']],
  describe_rules_file: [['rules', 'read']],
  describe_statement_formats_file: [['formats', 'read']],
  list_versions: [],
  get_version: [],
  restore_version: [],
  get_transaction_approval: [['tables', 'read']],
  update_records: [['records', 'write']],
};

const LEVEL_TITLE = { read: 'Read', write: 'Write' };

export const turnedOff = ([area, level]: Need) =>
  `Turned off in HomeCapital: Settings > Claude MCP > ${AREA_TITLES[area]} needs ${LEVEL_TITLE[level]}. Ask the user to allow it there.`;

const answerOf = <T>(result: Result<T>): ToolAnswer =>
  result.ok ? { ok: true, data: result.data } : { ok: false, message: result.issues.map((i) => i.message).join('\n') };

const ok = (data: unknown): ToolAnswer => ({ ok: true, data });

const failed = (message: string): ToolAnswer => ({ ok: false, message });

type Listing = {
  list(options: Record<string, unknown>): {
    items: unknown[];
    total: number;
    totalPages: number;
    page: number;
    size: number;
  };
  describe?: () => { exportColumns: string[]; searchColumns: string[] };
};

type BatchUpdated = {
  get(id: number): Record<string, unknown> | null;
  batchUpdate(ids: number[], patch: Record<string, unknown>): Result<unknown>;
};

type Summary = { summary(options: { from: string; to: string; currency: string }): Result<unknown> };

type RuleCounts = { name: string; enabled: boolean; pending: number; conflicts: number };

export class McpTools {
  constructor(private readonly deps: McpDeps) {}

  call(name: string, args: unknown): Promise<ToolAnswer> {
    return Promise.resolve(this.answer(name, args));
  }

  private answer(name: string, args: unknown): ToolAnswer {
    if (!(name in CATALOG)) return failed(`HomeCapital has no tool ${name}`);
    const tool = name as ToolName;
    const parsed = inputOf(tool).safeParse(args ?? {});
    if (!parsed.success)
      return failed(
        parsed.error.issues.map((issue) => `${issue.path.join('.') || 'arguments'}: ${issue.message}`).join('\n'),
      );
    const missing = NEEDS[tool].find(([area, level]) => !this.deps.settings.allows(area, level));
    if (missing) return failed(turnedOff(missing));
    try {
      return this.run(tool, parsed.data);
    } catch (err) {
      return failed(err instanceof Error ? err.message : String(err));
    }
  }

  private run(tool: ToolName, args: unknown): ToolAnswer {
    switch (tool) {
      case 'get_status':
        return this.status();
      case 'list_tables':
        return this.tables();
      case 'read_table':
        return this.readTable(args as ToolArgs<'read_table'>);
      case 'get_report':
        return this.report(args as ToolArgs<'get_report'>);
      case 'export_rules':
        return ok(JSON.parse(this.services.rules.toFile()));
      case 'preview_classification':
        return this.previewClassification((args as ToolArgs<'preview_classification'>).rules_json);
      case 'import_rules':
        return this.replace('rules', (args as ToolArgs<'import_rules'>).rules_json);
      case 'export_statement_formats':
        return ok(JSON.parse(this.services.statementFormats.toFile()));
      case 'preview_statement_format':
        return this.previewFormat(args as ToolArgs<'preview_statement_format'>);
      case 'preview_statement_import':
        return this.previewImport(args as ToolArgs<'preview_statement_import'>);
      case 'import_statement_formats':
        return this.replace('statement_formats', (args as ToolArgs<'import_statement_formats'>).formats_json);
      case 'describe_rules_file':
        return ok(RULES_GUIDE);
      case 'describe_statement_formats_file':
        return ok(FORMATS_GUIDE);
      case 'list_versions':
        return this.versions((args as ToolArgs<'list_versions'>).kind);
      case 'get_version':
        return this.version((args as ToolArgs<'get_version'>).id);
      case 'restore_version':
        return this.restore((args as ToolArgs<'restore_version'>).id);
      case 'get_transaction_approval':
        return this.approval((args as ToolArgs<'get_transaction_approval'>).transaction_id);
      case 'update_records':
        return this.updateRecords(args as ToolArgs<'update_records'>);
    }
  }

  private get services(): Services {
    return this.deps.services();
  }

  private approval(transactionId: number): ToolAnswer {
    const records = this.services.transactionLinks.records(transactionId);
    if (!records.ok) return answerOf(records);
    const { status } = records.data;
    if (status === 'pending') return ok({ transaction_id: transactionId, status, note: PENDING_NOTE });
    const shown = records.data.records;
    return ok({
      transaction_id: transactionId,
      status,
      approvals: this.services.approvals.standingOf(transactionId).map((approval) => {
        const linked = approval.record
          ? shown.find(
              (each) =>
                each.table === approval.record?.table &&
                each.id === approval.record.id &&
                (each.direction ?? null) === approval.record.direction,
            )
          : undefined;
        const seesExpenses = this.deps.settings.allows('records', 'read');
        return {
          action: approval.action,
          by: approval.source,
          at: new Date(approval.approved_at * 1000).toISOString(),
          rules: approval.rule_refs,
          ...(seesExpenses
            ? {
                previous_category:
                  approval.previous_category_id === null
                    ? null
                    : (this.services.categories.get(approval.previous_category_id)?.name ?? null),
              }
            : {}),
          record: linked ? this.recordShown(linked) : null,
          edited_after: approval.edited,
        };
      }),
    });
  }

  private recordShown({ table, id, label, original_amount: amount, description }: LinkedRecord) {
    const need: Need = [areaOfTable(table), 'read'];
    if (!this.deps.settings.allows(...need)) return { table, id, note: turnedOff(need) };
    return { table, id, label, original_amount: amount, description };
  }

  private updateRecords(args: ToolArgs<'update_records'>): ToolAnswer {
    const { table, ids, ...given } = args;
    const fields: readonly string[] = UPDATE_FIELDS[table];
    const values = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined));
    const shown = `Fields: ${fields.join(', ')}`;
    const foreign = Object.keys(values).filter((field) => !fields.includes(field));
    if (foreign.length > 0) return failed(`${table} has no ${foreign.join(', ')}. ${shown}`);
    if (Object.keys(values).length === 0) return failed(`Give at least one value. ${shown}`);

    const { category, ...flags } = values;
    const patch: Record<string, unknown> = flags;
    if (typeof category === 'string') {
      const id = this.categoryId(table, category);
      if (id === undefined)
        return failed(errorNameNotFound(table === 'expenses' ? 'Category' : 'Income category', category));
      patch.category_id = id;
    }

    const service = this.services[table] as unknown as BatchUpdated;
    const chosen = [...new Set(ids)];
    const unknown = chosen.filter((id) => service.get(id) === null);
    if (unknown.length > 0) return failed(`${table} has no rows with ids ${unknown.join(', ')}. Nothing was changed`);
    const differs = (id: number) => {
      const row = service.get(id);
      return Object.entries(patch).some(([field, value]) => row?.[field] !== value);
    };
    const differing = chosen.filter(differs);
    const result = service.batchUpdate(differing, patch);
    if (!result.ok) return answerOf(result);
    const kept = differing.filter(differs).length;
    const updated = differing.length - kept;
    const unchanged = chosen.length - differing.length;
    if (updated > 0) this.deps.onWritten();
    return ok({
      table,
      updated,
      ...(unchanged > 0 ? { unchanged } : {}),
      ...(kept > 0 ? { kept, note: KEPT_NOTE } : {}),
    });
  }

  private categoryId(table: UpdatedTable, name: string): number | undefined {
    const service = table === 'expenses' ? this.services.categories : this.services.incomeCategories;
    const key = name.trim().toLowerCase();
    return service.choices().find((category) => category.name.trim().toLowerCase() === key)?.id;
  }

  private status(): ToolAnswer {
    const access = this.deps.settings.state();
    return ok({
      open: true,
      database: this.deps.demoOpen() ? 'demo' : 'own data',
      version: this.deps.version,
      access: Object.fromEntries((Object.keys(access) as McpArea[]).map((area) => [AREA_TITLES[area], access[area]])),
    });
  }

  private listing(table: TableKey): Listing {
    return this.services[TABLES[table].service];
  }

  private tables(): ToolAnswer {
    const closed = (['records', 'tables'] as const).filter((area) => !this.deps.settings.allows(area, 'read'));
    const readable = (Object.keys(TABLES) as TableKey[]).filter((key) =>
      this.deps.settings.allows(areaOfTable(key), 'read'),
    );
    return ok({
      ...(closed.length > 0 ? { note: closed.map((area) => turnedOff([area, 'read'])).join('\n') } : {}),
      amounts: AMOUNTS_NOTE,
      tables: readable.map((key) => {
        const listing = this.listing(key);
        const table: { title: string; sign?: string; note?: string } = TABLES[key];
        return {
          key,
          title: table.title,
          ...(listing.describe
            ? { columns: listing.describe().exportColumns, search: listing.describe().searchColumns }
            : {}),
          ...(table.sign ? { sign: table.sign } : {}),
          ...(table.note ? { note: table.note } : {}),
        };
      }),
    });
  }

  private readTable(args: ToolArgs<'read_table'>): ToolAnswer {
    const need: Need = [areaOfTable(args.table), 'read'];
    if (!this.deps.settings.allows(...need)) return failed(turnedOff(need));
    const listed = this.listing(args.table).list({
      ...(args.search === undefined ? {} : { search: args.search }),
      ...(args.sort === undefined ? {} : { sortBy: args.sort }),
      ...(args.order === undefined ? {} : { sortOrder: args.order }),
      ...(args.from === undefined ? {} : { date_from: args.from }),
      ...(args.to === undefined ? {} : { date_to: args.to }),
      ...(args.currency === undefined ? {} : { currency: args.currency }),
      page: args.page ?? 1,
      size: Math.min(args.size ?? MAX_PAGE_SIZE, MAX_PAGE_SIZE),
    });
    return ok({
      table: args.table,
      total: listed.total,
      page: listed.page,
      pages: listed.totalPages,
      size: listed.size,
      rows: listed.items,
    });
  }

  private report(args: ToolArgs<'get_report'>): ToolAnswer {
    const service = this.services[REPORTS[args.report].service] as unknown as Summary;
    return answerOf(service.summary({ from: args.from, to: args.to, currency: args.currency }));
  }

  private replace(kind: VersionKind, text: string): ToolAnswer {
    const replaced = this.services.versions.replace(kind, text, 'mcp');
    if (replaced.ok && replaced.data.saved_version !== null) this.deps.onWritten();
    return answerOf(replaced);
  }

  private versionKind(id: number): VersionKind | undefined {
    return (['rules', 'statement_formats'] as const).find((kind) =>
      this.services.versions.list(kind).versions.some((version) => version.id === id),
    );
  }

  private versions(kind: VersionKind): ToolAnswer {
    const need: Need = [AREA_OF_KIND[kind], 'read'];
    if (!this.deps.settings.allows(...need)) return failed(turnedOff(need));
    return ok(this.services.versions.list(kind));
  }

  private version(id: number): ToolAnswer {
    const kind = this.versionKind(id);
    if (kind === undefined) return answerOf(this.services.versions.file(id));
    const need: Need = [AREA_OF_KIND[kind], 'read'];
    if (!this.deps.settings.allows(...need)) return failed(turnedOff(need));
    const file = this.services.versions.file(id);
    return file.ok ? ok(JSON.parse(file.data)) : answerOf(file);
  }

  private restore(id: number): ToolAnswer {
    const kind = this.versionKind(id);
    if (kind === undefined) return answerOf(this.services.versions.restore(id, 'mcp'));
    const need: Need = [AREA_OF_KIND[kind], 'write'];
    if (!this.deps.settings.allows(...need)) return failed(turnedOff(need));
    const restored = this.services.versions.restore(id, 'mcp');
    if (restored.ok && restored.data.saved_version !== null) this.deps.onWritten();
    return answerOf(restored);
  }

  private ruleCounts(services: Services): RuleCounts[] {
    return services.rules
      .list({ size: 10_000 })
      .items.map(({ name, enabled, pending, conflicts }) => ({ name, enabled, pending, conflicts }));
  }

  private previewClassification(text: string): ToolAnswer {
    const now = this.ruleCounts(this.services);
    return inCopy(this.deps.db(), this.deps.now, (copy) => {
      const replaced = copy.versions.replace('rules', text, 'mcp');
      if (!replaced.ok) return answerOf(replaced);
      const after = this.ruleCounts(copy);
      const names = [...new Set([...now, ...after].map((rule) => rule.name))];
      const countsOf = (rules: RuleCounts[], name: string) => {
        const rule = rules.find((each) => each.name === name);
        return rule ? { enabled: rule.enabled, pending: rule.pending, conflicts: rule.conflicts } : null;
      };
      return ok({
        rules: names.map((name) => ({ name, now: countsOf(now, name), after: countsOf(after, name) })),
        skipped: replaced.data.failed,
      });
    });
  }

  private readIn(
    services: Services,
    args: StatementFileInput & { format_name?: string; format_json?: string },
  ): Result<ReadStatement> {
    const file = statementFile(args);
    if (!file.ok) return file;
    let formatName = args.format_name;
    if (args.format_json !== undefined) {
      let item: unknown;
      try {
        item = JSON.parse(args.format_json);
      } catch {
        return { ok: false, issues: [{ message: 'format_json is not JSON' }] };
      }
      if (item === null || typeof item !== 'object')
        return { ok: false, issues: [{ message: 'format_json holds one format' }] };
      const given = (Array.isArray((item as { formats?: unknown }).formats) ? item : { formats: [item] }) as {
        formats: { name?: unknown }[];
      };
      if (given.formats.length !== 1) return { ok: false, issues: [{ message: 'format_json holds one format' }] };
      const imported = services.statementFormats.importFile(JSON.stringify(given), { replace: true });
      if (!imported.ok) return imported;
      formatName = String(given.formats[0].name);
    }
    return readStatement(file.data, services.statementFormats.all(), formatName);
  }

  private shownRead(services: Services, read: ReadStatement) {
    const [header = []] = read.rows;
    const asObjects = (rows: string[][], columns: string[]) =>
      rows.map((row) => Object.fromEntries(columns.map((name, index) => [name, row[index] ?? ''])));
    const dates = services.transactions.statementDates(read.steps);
    const account = accountOf(read, services.accounts.choices());
    return {
      format: read.format.name,
      fitting_formats: read.fitting,
      header,
      rows: read.rows.length - 1,
      period: dates ? { from: dates.from, to: dates.to } : null,
      without_transactions: withoutTransactions(read) ? { account: account?.label ?? null, period: null } : null,
      steps: read.steps.map((step, index) => {
        const [stepHeader = [], ...rows] = step.rows;
        const firstCalculated = Object.keys(step.calculated ?? {})
          .filter(isCalculatedField)
          .map((field) => ({
            field,
            amounts: services.transactions.statementAmounts(step, { field }).slice(0, FIRST_ROWS),
          }));
        return {
          name: step.name,
          rows: read.counts[index]?.rows ?? rows.length,
          also_taken_by_other_steps: read.counts[index]?.overlap ?? 0,
          columns: step.columns,
          first_rows: asObjects(rows.slice(0, FIRST_ROWS), stepHeader),
          ...(firstCalculated.length === 0
            ? {}
            : {
                calculated: step.calculated,
                first_calculated: rows
                  .slice(0, FIRST_ROWS)
                  .map((_, at) =>
                    Object.fromEntries(firstCalculated.map(({ field, amounts }) => [field, amounts[at]])),
                  ),
              }),
        };
      }),
      untaken: { rows: read.untaken.length - 1, first_rows: asObjects(read.untaken.slice(1, FIRST_ROWS + 1), header) },
    };
  }

  private previewFormat(args: ToolArgs<'preview_statement_format'>): ToolAnswer {
    if (args.format_json === undefined) {
      const read = this.readIn(this.services, args);
      return read.ok ? ok(this.shownRead(this.services, read.data)) : answerOf(read);
    }
    return inCopy(this.deps.db(), this.deps.now, (copy) => {
      const read = this.readIn(copy, args);
      return read.ok ? ok(this.shownRead(copy, read.data)) : answerOf(read);
    });
  }

  private previewImport(args: ToolArgs<'preview_statement_import'>): ToolAnswer {
    return inCopy(this.deps.db(), this.deps.now, (copy) => {
      const read = this.readIn(copy, args);
      if (!read.ok) return answerOf(read);
      const dates = copy.transactions.statementDates(read.data.steps);
      const empty = withoutTransactions(read.data);
      const accounts = copy.accounts.choices();
      const accountId = args.account_id ?? (empty ? accountOf(read.data, accounts)?.id : undefined);
      const choices: ImportChoices = {
        ...(accountId === undefined ? {} : { account_id: accountId }),
        ...(args.period_from === undefined ? {} : { period_from: args.period_from }),
        ...(args.period_to === undefined ? {} : { period_to: args.period_to }),
        ...(args.time_zone === undefined ? {} : { time_zone: args.time_zone }),
      };
      const [steps, options] = importArguments(read.data, dates ?? {}, choices);
      const imported = copy.transactions.importStatement(steps, options);
      if (!imported.ok) return answerOf(imported);
      const result = imported.data;
      const created =
        result.statement_import_id === null
          ? { items: [], total: 0 }
          : copy.transactions.list({
              statement_import_id: [result.statement_import_id],
              size: LISTED_TRANSACTIONS,
              sortBy: 'date',
              sortOrder: 'asc',
            });
      return ok({
        format: read.data.format.name,
        period: options.period,
        without_transactions: empty
          ? { account: accounts.find(({ id }) => id === accountId)?.label ?? null, period: options.period }
          : null,
        imported: result.imported,
        duplicates: result.duplicates,
        changed: result.changed,
        failed: result.failed,
        steps: result.steps,
        failed_rows: result.failedRows,
        duplicate_rows: result.duplicateRows,
        changed_rows: result.changedRows,
        auto_approved: result.auto_approved,
        reviews_opened: result.reviewed,
        transactions: {
          total: created.total,
          listed: created.items.map((row) => ({
            date: row.date,
            amount: row.original_amount,
            currency: row.original_currency,
            description: row.bank_description,
            account: row.account_name,
            status: row.status,
            proposal: row.proposal,
          })),
        },
      });
    });
  }
}
