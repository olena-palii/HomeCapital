import { z } from 'zod';
import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import {
  builtInRuleKinds,
  columnsNamed,
  commissionTypes,
  debtDirections,
  ruleActions,
  ruleLevels,
  ruleTables,
  ruleTransferTypes,
  taxBases,
  taxTypes,
} from '@db';
import type {
  BuiltInRuleKind,
  DeleteResult,
  ExportOptions,
  FilterOptions,
  InsertResult,
  ListOptions,
  ListResult,
  ReadRepository,
  Relation,
  Repository,
  RuleAction,
  RuleField,
  RuleKind,
  RuleLevel,
  RuleListLevel,
  RuleOperator,
  RulePeriod,
  RuleTable,
  Selection,
  SortSpec,
  StoredRuleCondition,
  StoredRuleResult,
  SumOptions,
  SumRow,
  Totals,
  UpdateResult,
  UpsertResult,
  ruleCategories,
  ruleConditions,
  rulePeriods,
  ruleResultLabelsView,
  ruleResults,
  rules,
  rulesView,
  rulesWithConditionsView,
} from '@db';
import {
  BooleanField,
  CrudService,
  EnumField,
  Field,
  StringField,
  WholeNumberField,
  inTransaction,
  localDate,
  zodIssues,
} from './core';
import type { CreateInputOf, FilterDtoOf, Issue, Result, Transact } from './core';
import type { FileService, SaveFileResult } from './files';
import type { SkippedItem, VersionSource, VersionStore } from './versions';
import { ACCOUNT_COLUMNS } from './record-accounts';
import { BUILT_IN_FIRST } from './built-in-rules';
import type { Origin } from '@db';
import type { CategoryService } from './categories';
import type { IncomeCategoryService } from './income-categories';
import type { InstitutionService } from './institutions';
import type { AccountService } from './accounts';
import type { TransactionService } from './transactions';
import {
  RULE_FIELDS,
  RULE_OPERATORS,
  conditionDraft,
  conditionIssue,
  errorNoCondition,
  takesAll,
  valueCount,
} from './rule-conditions';
import type { ConditionDraft, RuleCondition, RuleFieldKind, RuleNames, RuleTransaction } from './rule-conditions';

export type RuleRow = (typeof rulesView)['$inferSelect'];

export type RuleRecord = (typeof rulesWithConditionsView)['$inferSelect'];

type RulesListener = (ids: number[], vacationsBefore?: RuleRecord) => void;

export type RuleResultInput = {
  action: RuleAction;
  table?: RuleTable | null;
  category_id?: number | null;
  income_category_id?: number | null;
  tax_type?: (typeof taxTypes)[number] | null;
  tax_base?: (typeof taxBases)[number] | null;
  commission_type?: (typeof commissionTypes)[number] | null;
  transfer_type?: (typeof ruleTransferTypes)[number] | null;
  debt_direction?: (typeof debtDirections)[number] | null;
  debt_deadline_days?: number | null;
};

type ResultValues = Omit<StoredRuleResult, 'label' | 'key'>;

export type RuleInsert = Omit<InferInsertModel<typeof rules>, 'id'> & {
  conditions?: StoredRuleCondition[];
  results?: ResultValues[];
  category_ids?: number[];
  periods?: RulePeriod[];
};

export type RuleInput = {
  name: string;
  enabled?: boolean;
  conditions: RuleCondition[];
  results: RuleResultInput[];
  level?: RuleLevel;
  auto_approve?: boolean;
  priority?: number;
};

export type VacationPatch = {
  category_id?: number | null;
  category_ids?: number[];
  periods?: RulePeriod[];
};

export type RuleResultLabel = (typeof ruleResultLabelsView)['$inferSelect'];

type RuleTableRow = InferSelectModel<typeof rules>;
type RuleTableInsert = InferInsertModel<typeof rules>;
type ConditionRow = InferSelectModel<typeof ruleConditions>;
type ConditionInsert = InferInsertModel<typeof ruleConditions>;
type ResultRow = InferSelectModel<typeof ruleResults>;
type ResultInsert = InferInsertModel<typeof ruleResults>;
type CategoryRow = InferSelectModel<typeof ruleCategories>;
type CategoryInsert = InferInsertModel<typeof ruleCategories>;
type PeriodRow = InferSelectModel<typeof rulePeriods>;
type PeriodInsert = InferInsertModel<typeof rulePeriods>;

export const errorRuleNameTaken = (name: string) => `Rule "${name}" already exists`;
export const errorConditionNotFound = (index: number, what: 'Institution' | 'Account', id: number) =>
  `Condition ${index + 1}: ${what} ${id} does not exist`;
export const errorNoResult = 'A rule needs a result';
export const errorDeadlineDays = 'Deadline after (days) must be a whole number of 0 or more';
export const errorResultEqual = (index: number, first: number) => `Result ${index + 1} is equal to Result ${first + 1}`;

const TABLE_VALUES: Record<RuleTable, readonly string[]> = {
  expenses: ['category_id'],
  incomes: ['income_category_id'],
  taxes: ['tax_type', 'tax_base'],
  commissions: ['commission_type'],
  dividends: [],
  transfers: ['transfer_type'],
  investments: [],
  crypto_investments: [],
  debts: ['debt_direction', 'debt_deadline_days'],
};

const RESULT_VALUES = [
  'category_id',
  'income_category_id',
  'tax_type',
  'tax_base',
  'commission_type',
  'transfer_type',
  'debt_direction',
  'debt_deadline_days',
] as const;

const UNKNOWN_VALUES: Partial<Record<RuleTable, readonly string[]>> = {
  taxes: ['tax_type', 'tax_base'],
  commissions: ['commission_type'],
};

class ListField extends Field {
  constructor(error: string) {
    const schema = z.array(z.unknown(), { error });
    super(schema, schema.optional());
  }

  exportFormat(value: unknown): string {
    return JSON.stringify(value ?? []);
  }
}

const LIMIT_NAMES = { exact_days: 'Exact days', close_days: 'Close days', close_percent: 'Close percent' } as const;
type LimitKey = keyof typeof LIMIT_NAMES;
const LIMIT_KEYS = Object.keys(LIMIT_NAMES) as LimitKey[];

const hasVacationOnlyField = (input: Record<string, unknown>) => VACATION_ONLY.some((key) => input[key] !== undefined);

const KIND_LIMITS: Record<BuiltInRuleKind, readonly LimitKey[]> = {
  transfer: ['exact_days', 'close_days', 'close_percent'],
  cash: ['exact_days', 'close_days', 'close_percent'],
  refund: ['exact_days', 'close_days'],
  commission: ['close_days', 'close_percent'],
  tax: ['exact_days', 'close_days'],
  vacation: [],
  debt: ['close_percent'],
};

const errorLimit = (key: LimitKey) =>
  key === 'close_percent'
    ? `${LIMIT_NAMES[key]} must be a whole number from 0 to 100`
    : `${LIMIT_NAMES[key]} must be a whole number of 0 or more`;

export const errorBuiltInFixed = 'A built-in rule keeps its name and its result';
export const errorCloseBelowExact = 'Close days cannot be below exact days';
export const errorCategoryNotFound = 'Category not found';
export const errorDateNotValid = 'Date is not valid';
export const errorLastBeforeFirst = 'The last date is before the first';
export const errorPeriodTwice = 'The period is listed twice';
export const errorVacationOnly = 'Only Vacations has categories and periods';

const VACATION_ONLY = ['category_id', 'category_ids', 'periods'];
const VACATION_FIELDS = ['enabled', 'conditions', ...VACATION_ONLY];

const isDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function periodsIssue(periods: unknown): string | undefined {
  if (!Array.isArray(periods)) return errorDateNotValid;
  const seen = new Set<string>();
  for (const period of periods as (Partial<RulePeriod> | null)[]) {
    if (!isDate(period?.date_from) || !isDate(period?.date_to)) return errorDateNotValid;
    if (period.date_to < period.date_from) return errorLastBeforeFirst;
    if (seen.has(period.date_from)) return errorPeriodTwice;
    seen.add(period.date_from);
  }
  return undefined;
}
export const errorBuiltInDelete = (name: string) => `Built-in rule "${name}" cannot be deleted`;
export const errorUnknownKind = (kind: unknown) =>
  `Rule kind "${JSON.stringify(kind).replace(/^"|"$/g, '')}" is not known`;

class LimitField extends Field {
  constructor(key: LimitKey) {
    const error = errorLimit(key);
    const number = z.number({ error }).int(error).gte(0, error);
    const schema = key === 'close_percent' ? number.lte(100, error) : number;
    super(schema, schema.optional());
    this.nullable();
  }

  exportFormat(value: unknown): string {
    return typeof value === 'number' ? String(value) : '';
  }
}

const ruleFields = () =>
  ({
    name: new StringField('name'),
    enabled: new BooleanField('enabled').default(true),
    conditions: new ListField(errorNoCondition),
    results: new ListField(errorNoResult),
    level: new EnumField('level', ruleLevels).default('suggestion'),
    auto_approve: new BooleanField('auto_approve').default(false),
    priority: new WholeNumberField('priority').default(0),
    exact_days: new LimitField('exact_days'),
    close_days: new LimitField('close_days'),
    close_percent: new LimitField('close_percent'),
  }) as const;

function keptLimits(row: Record<string, unknown>, kind: RuleKind = 'custom'): Record<LimitKey, unknown> {
  const own = kind === 'custom' ? [] : KIND_LIMITS[kind];
  return Object.fromEntries(LIMIT_KEYS.map((key) => [key, own.includes(key) ? (row[key] ?? null) : null])) as Record<
    LimitKey,
    unknown
  >;
}

type Fields = ReturnType<typeof ruleFields>;

function keptResult(input: unknown): ResultValues {
  const item = (input ?? {}) as Record<string, unknown>;
  const table = item.action === 'ignore' ? null : ((item.table as RuleTable | null | undefined) ?? null);
  const keep = table && (ruleTables as readonly string[]).includes(table) ? TABLE_VALUES[table] : [];
  const out: Record<string, unknown> = { action: item.action, table };
  for (const key of RESULT_VALUES) out[key] = keep.includes(key) ? (item[key] ?? null) : null;
  for (const key of (table && UNKNOWN_VALUES[table]) || [])
    if (out[key] == null || out[key] === '') out[key] = 'unknown';
  if (table === 'transfers' && (out.transfer_type == null || out.transfer_type === '')) out.transfer_type = 'transfer';
  return out as ResultValues;
}

function resultKey(result: unknown): string {
  const kept = keptResult(result);
  return JSON.stringify([kept.action, kept.table, ...RESULT_VALUES.map((key) => kept[key] ?? null)]);
}

function withUniqueValues(input: unknown): unknown {
  const item = (input ?? {}) as Record<string, unknown>;
  if (valueCount(item.operator as RuleOperator) !== 'many' || !Array.isArray(item.values)) return input;
  return { ...item, values: [...new Set(item.values)] };
}

function normalizedRule(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...input };
  if (Array.isArray(input.conditions)) out.conditions = input.conditions.map(withUniqueValues);
  if (Array.isArray(input.results)) out.results = input.results.map(keptResult);
  const isChoice = (Array.isArray(input.results) && input.results.length > 1) || input.level === 'choice';
  if (isChoice) out.level = 'suggestion';
  const keepsAutoApproval = out.level === 'sure';
  if (!keepsAutoApproval) out.auto_approve = false;
  return out;
}

type FileResult = {
  action: RuleAction;
  table?: RuleTable;
  category?: string;
  income_category?: string;
  tax_type?: string;
  tax_base?: string;
  commission_type?: string;
  transfer_type?: string;
  debt_direction?: string;
  debt_deadline_days?: number;
};

type FileRule = {
  name: string;
  enabled: boolean;
  conditions: { field: string; operator: string; values: unknown[] }[];
  results: FileResult[];
  level: RuleLevel;
  auto_approve: boolean;
  priority: number;
};

type FileBuiltIn = {
  name: string;
  kind: BuiltInRuleKind;
  enabled: boolean;
  auto_approve: boolean;
  priority: number;
  exact_days?: number | null;
  close_days?: number | null;
  close_percent?: number | null;
  conditions: FileRule['conditions'];
};

type FileVacations = {
  name: string;
  kind: 'vacation';
  enabled: boolean;
  category?: string;
  categories: string[];
  periods: RulePeriod[];
  conditions: FileRule['conditions'];
};

const RULES_FILE = z.array(z.record(z.string(), z.unknown()));

export type RulesImport = {
  imported: number;
  replaced: number;
  duplicates: number;
  failed: { place: number; name: string; message: string }[];
  existing: string[];
};

type StoredNames = 'ask' | 'replace' | 'skip';

export const errorRulesFile = 'The file is not a file of rules';
export const errorRuleTwice = (name: string) => `Rule "${name}" is in the file twice`;
export const errorNameNotFound = (what: string, name: unknown) => `${what} "${String(name)}" is not found`;

function sameRule(rule: Record<string, unknown>, stored: RuleRecord): boolean {
  const conditions = (items: unknown) =>
    ((items ?? []) as RuleCondition[]).map(({ field, operator, values }) => [field, operator, values]);
  const results = (items: unknown) =>
    ((items ?? []) as Record<string, unknown>[]).map((item) =>
      ['action', 'table', ...RESULT_VALUES].map((key) => item[key] ?? null),
    );
  const values = (row: Record<string, unknown>) =>
    JSON.stringify([
      row.enabled,
      conditions(row.conditions),
      results(row.results),
      row.level,
      row.auto_approve,
      row.priority ?? 0,
    ]);
  return values(rule) === values(normalizedRule({ ...stored }));
}

function sameBuiltIn(rule: Record<string, unknown>, stored: RuleRecord): boolean {
  const values = (row: Record<string, unknown>) =>
    JSON.stringify([
      row.enabled,
      row.auto_approve,
      row.priority,
      ...LIMIT_KEYS.map((key) => row[key] ?? null),
      ((row.conditions ?? []) as RuleCondition[]).map(({ field, operator, values: own }) => [field, operator, own]),
    ]);
  return values(rule) === values({ ...stored });
}

function sameVacation(rule: Partial<RuleInsert>, stored: RuleRecord): boolean {
  const conditions = (items: StoredRuleCondition[]) =>
    items.map(({ field, operator, values }) => [field, operator, values]);
  const values = (
    enabled: unknown,
    category: number | null,
    categories: number[],
    periods: RulePeriod[],
    own: StoredRuleCondition[],
  ) =>
    JSON.stringify([
      enabled,
      category,
      [...categories].sort((a, b) => a - b),
      periods.map(({ date_from, date_to }) => [date_from, date_to]),
      conditions(own),
    ]);
  const sent = values(
    rule.enabled ?? stored.enabled,
    rule.results ? (rule.results[0]?.category_id ?? null) : (stored.results[0]?.category_id ?? null),
    rule.category_ids ?? stored.vacation_category_ids,
    rule.periods ?? stored.periods,
    rule.conditions ?? stored.conditions,
  );
  return (
    sent ===
    values(
      stored.enabled,
      stored.results[0]?.category_id ?? null,
      stored.vacation_category_ids,
      stored.periods,
      stored.conditions,
    )
  );
}

export type RuleFieldInfo = { value: RuleField; label: string; kind: RuleFieldKind; operators: RuleOperator[] };

export type RuleListOptions = Omit<
  NonNullable<Parameters<CrudService<RuleRow, RuleInsert, Fields>['list']>[0]>,
  'level'
> & {
  result?: (RuleTable | 'ignore')[];
  level?: RuleListLevel[];
  kind?: ('builtin' | 'custom')[];
};

const namesCounts = (options: object): boolean =>
  columnsNamed(options).some((column) => column === 'pending' || column === 'conflicts');

const NAME_SORT: SortSpec<RuleRecord>[] = [{ column: 'name', order: 'asc', alphanumeric: true }];

const RULE_ORDER: SortSpec<RuleRecord>[] = [{ column: 'kind_order', order: 'asc' }, ...NAME_SORT];

export class RuleStore implements Repository<RuleRow, RuleInsert> {
  readonly name = 'rules';
  readonly columns: readonly (keyof RuleRow)[];

  constructor(
    private readonly table: Repository<RuleTableRow, RuleTableInsert>,
    private readonly conditions: Repository<ConditionRow, ConditionInsert>,
    private readonly results: Repository<ResultRow, ResultInsert>,
    private readonly categories: Repository<CategoryRow, CategoryInsert>,
    private readonly periods: Repository<PeriodRow, PeriodInsert>,
    private readonly view: ReadRepository<RuleRow>,
    private readonly plain: ReadRepository<RuleRecord>,
    private readonly transact: Transact,
  ) {
    this.columns = view.columns;
  }

  private selected(selection: Selection<RuleRow>): RuleRecord[] {
    if (namesCounts({ selection })) return this.view.export({ selection, sort: [] });
    return this.plain.export({ selection: selection as Selection<RuleRecord>, sort: [] });
  }

  find(filter: Partial<RuleRow>): RuleRow[] {
    return this.view.find(filter);
  }

  list(options: ListOptions<RuleRow>, total?: number): ListResult<RuleRow> {
    const first = { ...options, sort: [], page: 1, size: 1 };
    const counted = total ?? (namesCounts(first) ? undefined : this.plain.list(first as ListOptions<RuleRecord>).total);
    return this.view.list(options, counted);
  }

  export(options: ExportOptions<RuleRow>): RuleRow[] {
    return this.view.export(options);
  }

  sum<K extends keyof RuleRow>(options: SumOptions<RuleRow, K>): SumRow<RuleRow, K>[] {
    return this.view.sum(options);
  }

  totals(options: FilterOptions<RuleRow> & { column: keyof RuleRow }): Totals {
    return this.view.totals(options);
  }

  filled(options: FilterOptions<RuleRow>): (keyof RuleRow)[] {
    return this.view.filled(options);
  }

  min<K extends keyof RuleRow>(column: K): RuleRow[K] | null {
    return this.view.min(column);
  }

  max<K extends keyof RuleRow>(column: K): RuleRow[K] | null {
    return this.view.max(column);
  }

  years(column: keyof RuleRow): number[] {
    return this.view.years(column);
  }

  distinct<K extends keyof RuleRow>(columns: readonly K[], options?: FilterOptions<RuleRow>): Pick<RuleRow, K>[] {
    return this.view.distinct(columns, options);
  }

  insert(rows: RuleInsert[]): InsertResult<RuleRow, RuleInsert> {
    const ids = this.transact(() => rows.map((row) => this.insertOne(row)));
    return { inserted: this.byIds(ids), duplicates: [] };
  }

  write(fresh: RuleInsert[], changed: { id: number; patch: Partial<RuleInsert> }[]): number[] {
    return this.transact(() => [
      ...fresh.map((row) => this.insertOne(row)),
      ...changed.map(({ id, patch }) => {
        this.updateOne(id, patch);
        return id;
      }),
    ]);
  }

  insertNew(rows: RuleInsert[]): RuleRow[] {
    return this.insert(rows).inserted;
  }

  upsert(): UpsertResult<RuleRow, RuleInsert> {
    throw new Error('Rules cannot be upserted');
  }

  replace(): void {
    throw new Error('Rules cannot be replaced');
  }

  update(selection: Selection<RuleRow>, patch: Partial<RuleInsert>): UpdateResult<RuleRow> {
    const stored = this.selected(selection);
    this.transact(() => {
      for (const row of stored) this.updateOne(row.id, patch, row.name);
    });
    return { updated: this.byIds(stored.map((row) => row.id)), duplicated: false };
  }

  delete(selection: Selection<RuleRow>): DeleteResult<RuleRow> {
    const stored = this.view.export({ selection, sort: [] });
    const ruleIdsDeletedWithTheirPartsByCascade = stored.map((row) => row.id);
    this.table.delete(ruleIdsDeletedWithTheirPartsByCascade);
    return { deleted: stored, blocked: [] };
  }

  relations(id: number): Relation[] {
    return this.table.relations(id);
  }

  private insertOne({
    conditions,
    results,
    category_ids: categoriesOfVacationsNeverInserted,
    periods: periodsOfVacationsNeverInserted,
    ...own
  }: RuleInsert): number {
    void categoriesOfVacationsNeverInserted;
    void periodsOfVacationsNeverInserted;
    const id = this.table.insert([own]).inserted[0].id;
    this.writeConditions(id, conditions ?? []);
    this.writeResults(id, results ?? []);
    return id;
  }

  private updateOne(
    id: number,
    { conditions, results, category_ids: categoryIds, periods, ...own }: Partial<RuleInsert>,
    name?: string,
  ): void {
    const rowWrittenToCarryChangeTime = Object.keys(own).length > 0 || name === undefined ? own : { name };
    this.table.update([id], rowWrittenToCarryChangeTime);
    if (conditions) {
      this.conditions.delete({ filter: { rule_id: id } });
      this.writeConditions(id, conditions);
    }
    if (results) {
      this.results.delete({ filter: { rule_id: id } });
      this.writeResults(id, results);
    }
    if (categoryIds) {
      this.categories.delete({ filter: { rule_id: id } });
      if (categoryIds.length > 0)
        this.categories.insert(categoryIds.map((categoryId) => ({ rule_id: id, category_id: categoryId })));
    }
    if (periods) {
      this.periods.delete({ filter: { rule_id: id } });
      if (periods.length > 0) this.periods.insert(periods.map((period) => ({ ...period, rule_id: id })));
    }
  }

  private writeConditions(ruleId: number, conditions: StoredRuleCondition[]): void {
    if (conditions.length === 0) return;
    this.conditions.insert(
      conditions.map(({ field, operator, values }, position) => ({
        rule_id: ruleId,
        position,
        field,
        operator,
        values,
      })),
    );
  }

  private writeResults(ruleId: number, results: ResultValues[]): void {
    if (results.length === 0) return;
    this.results.insert(results.map((result, position) => ({ ...result, rule_id: ruleId, position })));
  }

  private byIds(ids: number[]): RuleRow[] {
    if (ids.length === 0) return [];
    const byId = new Map(this.view.export({ selection: ids, sort: [] }).map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }
}

export class RuleService extends CrudService<RuleRow, RuleInsert, Fields> {
  protected fields: Fields;
  protected searchColumns: (keyof RuleRow)[] = ['name', 'condition_values'];

  override list(options: RuleListOptions = {}): ReturnType<CrudService<RuleRow, RuleInsert, Fields>['list']> {
    return super.list(options as Parameters<CrudService<RuleRow, RuleInsert, Fields>['list']>[0]);
  }

  protected override toRepoFilter(
    filter: FilterDtoOf<Fields> & { result?: string[]; level?: string[]; kind?: string[] },
  ): FilterOptions<RuleRow> {
    const { result, level, kind, ...own } = filter ?? {};
    const options = super.toRepoFilter(own);
    const oneOf = [...(options.oneOf ?? [])];
    if (level?.length) oneOf.push({ column: 'level', values: level });
    if (kind?.length)
      oneOf.push({
        column: 'kind',
        values: kind.flatMap((each) =>
          each === 'builtin' ? [...builtInRuleKinds] : each === 'custom' ? ['custom'] : [],
        ),
      });
    if (result?.length) {
      const ids = this.resultLabels
        .export({ selection: { oneOf: [{ column: 'kind', values: result }] }, sort: [] })
        .map((row) => row.rule_id);
      oneOf.push({ column: 'id', values: ids.length > 0 ? [...new Set(ids)] : [-1] });
    }
    return oneOf.length > 0 ? { ...options, oneOf } : options;
  }

  conditionFields(): RuleFieldInfo[] {
    return (Object.entries(RULE_FIELDS) as [RuleField, (typeof RULE_FIELDS)[RuleField]][])
      .map(([value, { label, kind }]) => ({ value, label, kind, operators: [...RULE_OPERATORS[kind]] }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  conditionDraft(transactionId: number): ConditionDraft[] {
    const transaction = this.subject(transactionId);
    return transaction ? conditionDraft(transaction) : [];
  }

  similar(transactionId: number, conditions: RuleCondition[], result: RuleResultInput): RuleRow[] {
    const transaction = this.subject(transactionId);
    if (!transaction || conditions.length === 0) return [];
    const key = resultKey(result);
    const ids = this.all()
      .filter(
        (rule) =>
          rule.kind === 'custom' &&
          rule.results.length === 1 &&
          resultKey(rule.results[0]) === key &&
          takesAll(rule.conditions as RuleCondition[], conditions, transaction),
      )
      .map((rule) => rule.id);
    return ids.flatMap((id) => this.get(id) ?? []);
  }

  private subject(transactionId: number): RuleTransaction | null {
    const transaction = this.transactions.get(transactionId);
    if (!transaction) return null;
    const institution = this.accounts.get(transaction.account_id)?.institution_id ?? -1;
    return { ...transaction, institution_id: institution };
  }

  protected defaultSort: SortSpec<RuleRow>[] = RULE_ORDER;

  constructor(
    private readonly store: RuleStore,
    private readonly records: ReadRepository<RuleRecord>,
    private readonly resultLabels: ReadRepository<RuleResultLabel>,
    private readonly categories: CategoryService,
    private readonly incomeCategories: IncomeCategoryService,
    private readonly institutions: InstitutionService,
    private readonly accounts: AccountService,
    private readonly transactions: TransactionService,
    private readonly files: FileService,
    private readonly transact: Transact,
    private readonly versions: VersionStore,
    private readonly now: () => Date = () => new Date(),
  ) {
    super(store);
    this.fields = ruleFields();
    this.categoryNames = () => categories.labelsBy('name');
    this.incomeCategoryNames = () => incomeCategories.labelsBy('name');
  }

  private readonly categoryNames: () => Map<number, string>;
  private readonly incomeCategoryNames: () => Map<number, string>;

  toFile(): string {
    const institutions = this.institutions.labelsBy('name');
    const accounts = new Map(
      this.accounts
        .choices()
        .map((account) => [
          account.id,
          Object.fromEntries(Object.entries(ACCOUNT_COLUMNS).map(([key, value]) => [key, value(account)])),
        ]),
    );
    const categories = this.categoryNames();
    const incomeCategories = this.incomeCategoryNames();
    const rules = this.records
      .export({ selection: {}, sort: RULE_ORDER })
      .map((rule): FileRule | FileBuiltIn | FileVacations => {
        const conditions = rule.conditions.map(({ field, operator, values }) => ({
          field,
          operator,
          values: values.flatMap((value): unknown[] => {
            if (field !== 'institution' && field !== 'account') return [value];
            const name = field === 'institution' ? institutions.get(Number(value)) : accounts.get(Number(value));
            return name === undefined ? [] : [name];
          }),
        }));
        const named = (key: string, value: unknown) => (value == null ? {} : { [key]: value });
        if (rule.kind === 'vacation') {
          const result = rule.results[0]?.category_id ?? null;
          return {
            name: rule.name,
            kind: rule.kind,
            enabled: rule.enabled,
            ...named('category', result === null ? null : categories.get(result)),
            categories: rule.vacation_category_ids.flatMap((id) => categories.get(id) ?? []),
            periods: rule.periods,
            conditions,
          };
        }
        if (rule.kind !== 'custom')
          return {
            name: rule.name,
            kind: rule.kind,
            enabled: rule.enabled,
            auto_approve: rule.auto_approve,
            priority: rule.priority,
            ...Object.fromEntries(KIND_LIMITS[rule.kind].map((key) => [key, rule[key]])),
            conditions,
          };
        const results = rule.results.map((result): FileResult => ({
          action: result.action,
          ...named('table', result.table),
          ...named('category', result.category_id === null ? null : categories.get(result.category_id)),
          ...named(
            'income_category',
            result.income_category_id === null ? null : incomeCategories.get(result.income_category_id),
          ),
          ...named('tax_type', result.tax_type),
          ...named('tax_base', result.tax_base),
          ...named('commission_type', result.commission_type),
          ...named('transfer_type', result.transfer_type),
          ...named('debt_direction', result.debt_direction),
          ...named('debt_deadline_days', result.debt_deadline_days),
        }));
        return {
          name: rule.name,
          enabled: rule.enabled,
          conditions,
          results,
          level: rule.level === 'sure' ? 'sure' : 'suggestion',
          auto_approve: rule.auto_approve,
          priority: rule.priority,
        };
      });
    return `${JSON.stringify(rules, null, 2)}\n`;
  }

  exportFile(): Promise<Result<SaveFileResult>> {
    return this.files.saveText(`rules-${localDate(this.now())}.json`, this.toFile());
  }

  importFile(text: string, options: { replace?: boolean; source?: VersionSource } = {}): Result<RulesImport> {
    return this.read(text, options.replace ? 'replace' : 'ask', 'imported', options.source ?? 'manual');
  }

  replaceAll(text: string): Result<{ items: number; failed: SkippedItem[] }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, issues: [{ message: errorRulesFile }] };
    }
    const shaped = RULES_FILE.safeParse(parsed);
    if (!shaped.success) return { ok: false, issues: [{ message: errorRulesFile }] };
    const kept = new Set(
      shaped.data.map((item) => (typeof item.name === 'string' ? item.name.trim().toLowerCase() : '')),
    );
    return inTransaction(this.transact, () => {
      const gone = this.records
        .find({})
        .filter((rule) => rule.kind === 'custom' && !kept.has(rule.name.trim().toLowerCase()))
        .map((rule) => rule.id);
      if (gone.length > 0) this.batchDelete(gone);
      const read = this.read(text, 'replace', 'imported', null);
      if (!read.ok) return read;
      return {
        ok: true,
        data: {
          items: this.records.find({}).length,
          failed: read.data.failed.map(({ name, message }) => ({ name, message })),
        },
      };
    });
  }

  importNew(text: string, origin: 'imported' | 'preloaded' = 'imported'): Result<RulesImport> {
    return this.read(text, 'skip', origin, null);
  }

  private read(
    text: string,
    stored: StoredNames,
    origin: Origin,
    versioned: VersionSource | null,
  ): Result<RulesImport> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, issues: [{ message: errorRulesFile }] };
    }
    const shaped = RULES_FILE.safeParse(parsed);
    if (!shaped.success) return { ok: false, issues: [{ message: errorRulesFile }] };
    const failed: RulesImport['failed'] = [];
    const byName = new Map(this.records.find({}).map((rule) => [rule.name.trim().toLowerCase(), rule]));
    const seen = new Set<string>();
    const fresh: Record<string, unknown>[] = [];
    const differing: { id: number; input: Record<string, unknown>; builtIn?: boolean }[] = [];
    const builtIns = new Map(
      [...byName.values()].filter((rule) => rule.kind !== 'custom').map((rule) => [rule.kind as string, rule]),
    );
    const seenKinds = new Set<string>();
    let duplicates = 0;
    for (const [index, item] of shaped.data.entries()) {
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      const fail = (message: string) => failed.push({ place: index + 1, name, message });
      if (item.kind !== undefined && item.kind !== 'custom') {
        const builtIn = typeof item.kind === 'string' ? builtIns.get(item.kind) : undefined;
        if (!builtIn) {
          fail(errorUnknownKind(item.kind));
          continue;
        }
        if (seenKinds.has(builtIn.kind)) {
          fail(errorRuleTwice(builtIn.name));
          continue;
        }
        seenKinds.add(builtIn.kind);
        if (name.toLowerCase() !== builtIn.name.toLowerCase()) {
          fail(errorBuiltInFixed);
          continue;
        }
        const { name: fixedName, kind: fixedKind, ...patch } = item;
        void fixedName;
        void fixedKind;
        const read =
          builtIn.kind === 'vacation'
            ? this.vacationFromFile(patch)
            : this.fromFile({ ...patch, auto_approve: patch.auto_approve ?? false });
        const checked = !read.ok
          ? read
          : builtIn.kind === 'vacation'
            ? this.checkVacation(builtIn, read.data)
            : this.checkBuiltIn(builtIn, read.data);
        if (!checked.ok) {
          fail(checked.issues[0].message);
          continue;
        }
        const same =
          builtIn.kind === 'vacation' ? sameVacation(checked.data, builtIn) : sameBuiltIn(checked.data, builtIn);
        if (same) duplicates += 1;
        else differing.push({ id: builtIn.id, input: { ...checked.data, name: builtIn.name }, builtIn: true });
        continue;
      }
      const key = name.toLowerCase();
      if (key && seen.has(key)) {
        fail(errorRuleTwice(name));
        continue;
      }
      seen.add(key);
      const read = this.fromFile(item);
      if (!read.ok) {
        fail(read.issues[0].message);
        continue;
      }
      const match = byName.get(key);
      if (match && match.kind !== 'custom') {
        fail(errorRuleNameTaken(name));
        continue;
      }
      const checked = this.check(read.data, match?.id);
      if (!checked.ok) {
        fail(checked.issues[0].message);
        continue;
      }
      if (!match) fresh.push(checked.data);
      else if (sameRule(checked.data, match)) duplicates += 1;
      else differing.push({ id: match.id, input: checked.data });
    }
    const existing = differing.map(({ input }) => String(input.name).trim());
    if (stored === 'ask' && existing.length > 0)
      return { ok: true, data: { imported: 0, replaced: 0, duplicates, failed, existing } };
    const builtInReplacesEvenWithoutAsking = ({ builtIn }: (typeof differing)[number]) =>
      stored === 'replace' || builtIn;
    const replaced = differing.filter(builtInReplacesEvenWithoutAsking);
    const versionedWrite = versioned !== null && fresh.length + replaced.length > 0 ? versioned : null;
    return inTransaction(this.transact, () => {
      if (versionedWrite) this.versions.take('rules', this.toFile(), versionedWrite);
      const written = this.store.write(
        fresh.map((row) => ({ ...row, origin }) as RuleInsert),
        replaced.map(({ id, input, builtIn }) => {
          if (!builtIn) return { id, patch: { ...input, origin } as RuleInsert };
          const { name: fixedName, ...patch } = input;
          void fixedName;
          return { id, patch: patch as RuleInsert };
        }),
      );
      if (written.length > 0) this.tell(written, builtIns.get('vacation'));
      if (versionedWrite) this.versions.take('rules', this.toFile(), versionedWrite);
      return {
        ok: true,
        data: {
          imported: fresh.length,
          replaced: replaced.length,
          duplicates,
          failed,
          existing:
            stored === 'skip'
              ? differing.filter(({ builtIn }) => !builtIn).map(({ input }) => String(input.name).trim())
              : [],
        },
      };
    });
  }

  private check(input: Record<string, unknown>, id?: number): Result<Record<string, unknown>> {
    const parsed = this.createSchema.safeParse(normalizedRule(input));
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const row = this.withDefaults(parsed.data);
    const issues = this.rowIssues({ ...row, id });
    return issues.length > 0 ? { ok: false, issues } : { ok: true, data: normalizedRule(row) };
  }

  private vacationFromFile(item: Record<string, unknown>): Result<Record<string, unknown>> {
    const { category, categories, periods, ...rest } = item;
    const read = this.fromFile(rest);
    if (!read.ok) return read;
    const names = this.categoryNames();
    const idOf = (name: unknown) => {
      const key = typeof name === 'string' ? name.trim().toLowerCase() : '';
      return [...names].find(([, each]) => each.trim().toLowerCase() === key)?.[0];
    };
    const sent: unknown[] = Array.isArray(categories) ? categories : [];
    const listed = [...(category == null ? [] : [category]), ...sent];
    const missing = listed.find((name) => idOf(name) === undefined);
    if (missing !== undefined) return { ok: false, issues: [{ message: errorNameNotFound('Category', missing) }] };
    return {
      ok: true,
      data: {
        ...read.data,
        category_id: category == null ? null : idOf(category),
        category_ids: sent.map(idOf),
        periods: periods ?? [],
      },
    };
  }

  private fromFile(item: Record<string, unknown>): Result<Record<string, unknown>> {
    const { conditions, results, ...rest } = item;
    const fail = (message: string): Result<never> => ({ ok: false, issues: [{ message }] });
    const idOf = (names: Map<number, string>, name: unknown) => {
      const key = typeof name === 'string' ? name.trim().toLowerCase() : '';
      return [...names].find(([, each]) => each.trim().toLowerCase() === key)?.[0];
    };
    const out: Record<string, unknown> = { ...rest };
    if (Array.isArray(results)) {
      const read: Record<string, unknown>[] = [];
      for (const result of results) {
        const { category, income_category: incomeCategory, ...own } = (result ?? {}) as Record<string, unknown>;
        const values: Record<string, unknown> = { ...own };
        if (category !== undefined && category !== null) {
          const id = idOf(this.categoryNames(), category);
          if (id === undefined) return fail(errorNameNotFound('Category', category));
          values.category_id = id;
        }
        if (incomeCategory !== undefined && incomeCategory !== null) {
          const id = idOf(this.incomeCategoryNames(), incomeCategory);
          if (id === undefined) return fail(errorNameNotFound('Income category', incomeCategory));
          values.income_category_id = id;
        }
        read.push(values);
      }
      out.results = read;
    } else if (results !== undefined) out.results = results;
    if (!Array.isArray(conditions)) return { ok: true, data: out };
    const institutions = this.institutions.labelsBy('name');
    const read: unknown[] = [];
    for (const condition of conditions) {
      const { field, values } = (condition ?? {}) as Record<string, unknown>;
      if ((field !== 'institution' && field !== 'account') || !Array.isArray(values)) {
        read.push(condition);
        continue;
      }
      const ids: number[] = [];
      for (const value of values) {
        if (field === 'institution') {
          const id = idOf(institutions, value);
          if (id === undefined) return fail(errorNameNotFound('Institution', value));
          ids.push(id);
        } else {
          const named = (value ?? {}) as Record<string, unknown>;
          const text = (part: unknown) => (typeof part === 'string' ? part : null);
          const found = this.accounts.lookup({
            institution: text(named.institution),
            name: text(named.account),
            number: text(named.account_number),
          });
          if (!found.ok) return found;
          ids.push(found.data.id);
        }
      }
      read.push({ ...(condition as object), values: ids });
    }
    return { ok: true, data: { ...out, conditions: read } };
  }

  override create(input: CreateInputOf<Fields>): Result<RuleRow> {
    if (hasVacationOnlyField(input)) return { ok: false, issues: [{ message: errorVacationOnly }] };
    const userRuleWithoutLimits = normalizedRule(input);
    for (const key of LIMIT_KEYS) delete userRuleWithoutLimits[key];
    return super.create(userRuleWithoutLimits);
  }

  override update(id: number, patch: Partial<CreateInputOf<Fields>> & VacationPatch): Result<RuleRow> {
    const stored = this.record(id);
    if (!stored) return super.update(id, patch);
    if (stored.kind === 'vacation') return this.updateVacation(stored, patch);
    if (hasVacationOnlyField(patch)) return { ok: false, issues: [{ message: errorVacationOnly }] };
    if (stored.kind !== 'custom') return this.updateBuiltIn(stored, patch);
    const merged: Record<string, unknown> = { ...normalizedRule({ ...stored, ...patch }), ...keptLimits({}) };
    const changes = Object.fromEntries(
      Object.keys(this.fields).map((key) => [key, merged[key] === undefined ? null : merged[key]]),
    );
    return super.update(id, changes);
  }

  private record(id: number): RuleRecord | null {
    return this.records.find({ id })[0] ?? null;
  }

  protected override storedRow(id: number): RuleRow | null {
    const stored = this.record(id);
    return stored && { ...stored, pending: 0, conflicts: 0 };
  }

  protected override storedRows(): RuleRow[] {
    return this.records.find({}).map((stored) => ({ ...stored, pending: 0, conflicts: 0 }));
  }

  override delete(id: number): Result<{ deleted: number }> {
    const stored = this.record(id);
    if (stored && stored.kind !== 'custom')
      return { ok: false, issues: [{ message: errorBuiltInDelete(stored.name) }] };
    return super.delete(id);
  }

  override batchDelete(selection: Parameters<CrudService<RuleRow, RuleInsert, Fields>['batchDelete']>[0]) {
    const selected = this.store.export({ selection: this.toRepoSelection(selection), sort: [] });
    const builtIn = selected.filter((rule) => rule.kind !== 'custom');
    const own = selected.filter((rule) => rule.kind === 'custom').map((rule) => rule.id);
    const result = own.length > 0 ? super.batchDelete(own) : null;
    if (result && !result.ok) return result;
    const done = result ? result.data : { deleted: 0, failed: 0, errors: [] };
    const errors = [...done.errors, ...builtIn.map((row) => ({ row, message: errorBuiltInDelete(row.name) }))];
    return { ok: true as const, data: { deleted: done.deleted, failed: errors.length, errors } };
  }

  private updateVacation(stored: RuleRecord, patch: Record<string, unknown>): Result<RuleRow> {
    const checked = this.checkVacation(stored, patch);
    if (!checked.ok) return checked;
    const { updated } = this.store.update([stored.id], checked.data);
    if (updated.length > 0) this.tell([stored.id], stored);
    return { ok: true, data: updated[0] };
  }

  private checkVacation(stored: RuleRecord, patch: Record<string, unknown>): Result<Partial<RuleInsert>> {
    const sent = Object.keys(patch).filter((key) => patch[key] !== undefined);
    if (sent.some((key) => !VACATION_FIELDS.includes(key)))
      return { ok: false, issues: [{ message: errorBuiltInFixed }] };
    const parsed = this.updateSchema.safeParse(
      Object.fromEntries(['enabled', 'conditions'].flatMap((key) => (sent.includes(key) ? [[key, patch[key]]] : []))),
    );
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const out: Partial<RuleInsert> = {};
    const issues: Issue[] = [];
    const missing = (id: unknown) => typeof id !== 'number' || this.categories.get(id) === null;
    if (typeof parsed.data.enabled === 'boolean') out.enabled = parsed.data.enabled;
    if (sent.includes('conditions')) {
      const conditions = normalizedRule({ conditions: patch.conditions ?? [] }).conditions as StoredRuleCondition[];
      if (conditions.length > 0) issues.push(...this.conditionIssues(conditions, stored.id));
      out.conditions = conditions;
    }
    if (sent.includes('category_id')) {
      if (patch.category_id !== null && missing(patch.category_id))
        issues.push({ field: 'category_id', message: errorCategoryNotFound });
      out.results =
        patch.category_id === null
          ? []
          : [keptResult({ action: 'create', table: 'expenses', category_id: patch.category_id })];
    }
    if (sent.includes('category_ids')) {
      const ids = Array.isArray(patch.category_ids) ? (patch.category_ids as unknown[]) : [null];
      if (ids.some(missing)) issues.push({ field: 'category_ids', message: errorCategoryNotFound });
      out.category_ids = [...new Set(ids as number[])];
    }
    if (sent.includes('periods')) {
      const message = periodsIssue(patch.periods);
      if (message) issues.push({ field: 'periods', message });
      else
        out.periods = (patch.periods as RulePeriod[])
          .map(({ date_from, date_to }) => ({ date_from, date_to }))
          .sort((a, b) => b.date_from.localeCompare(a.date_from));
    }
    return issues.length > 0 ? { ok: false, issues } : { ok: true, data: out };
  }

  private updateBuiltIn(stored: RuleRecord, patch: Record<string, unknown>): Result<RuleRow> {
    const checked = this.checkBuiltIn(stored, patch);
    if (!checked.ok) return checked;
    return super.update(stored.id, checked.data);
  }

  private checkBuiltIn(stored: RuleRecord, patch: Record<string, unknown>): Result<Record<string, unknown>> {
    if (['name', 'results', 'level'].some((key) => patch[key] !== undefined))
      return { ok: false, issues: [{ message: errorBuiltInFixed }] };
    const merged: Record<string, unknown> = { ...stored, ...patch };
    const changes: Record<string, unknown> = {
      enabled: merged.enabled,
      auto_approve: merged.auto_approve,
      priority: merged.priority,
      conditions: normalizedRule({ conditions: merged.conditions ?? [] }).conditions,
      ...keptLimits(merged, stored.kind),
    };
    const noneLimitsCheckedByKindLater = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== null),
    );
    const parsed = this.updateSchema.safeParse(noneLimitsCheckedByKindLater);
    if (!parsed.success) return { ok: false, issues: zodIssues(parsed.error) };
    const issues = this.rowIssues({ ...stored, ...changes, ...parsed.data });
    return issues.length > 0 ? { ok: false, issues } : { ok: true, data: { ...changes, ...parsed.data } };
  }

  resetBuiltIn(): void {
    const builtIn = this.records.export({
      selection: { oneOf: [{ column: 'kind', values: [...builtInRuleKinds] }] },
      sort: [],
    });
    const changed = builtIn.map((rule) => ({
      id: rule.id,
      patch: {
        ...BUILT_IN_FIRST[rule.kind as BuiltInRuleKind],
        conditions: [],
        ...(rule.kind === 'vacation' ? { results: [], category_ids: [], periods: [] } : {}),
      },
    }));
    const written = this.store.write([], changed);
    if (written.length > 0)
      this.tell(
        written,
        builtIn.find((rule) => rule.kind === 'vacation'),
      );
  }

  private readonly writtenListeners: RulesListener[] = [];

  onWritten(listener: RulesListener): void {
    this.writtenListeners.push(listener);
  }

  protected override afterWrite(rows: RuleRow[]): void {
    this.tell(rows.map((row) => row.id));
  }

  private tell(ids: number[], vacations?: RuleRecord): void {
    const before = vacations && ids.includes(vacations.id) ? vacations : undefined;
    for (const listener of this.writtenListeners) listener(ids, before);
  }

  all(ids?: number[]): RuleRecord[] {
    return this.records.export({ selection: ids ?? {}, sort: NAME_SORT });
  }

  builtIn(kind: BuiltInRuleKind): RuleRecord {
    const [rule] = this.records.export({ selection: { oneOf: [{ column: 'kind', values: [kind] }] }, sort: [] });
    return rule;
  }

  names(): RuleNames {
    const institutions = this.institutions.labelsBy('name');
    const accounts = new Map(this.accounts.choices().map((account) => [account.id, account.label]));
    return { institution: (id) => institutions.get(id), account: (id) => accounts.get(id) };
  }

  protected override rowIssues(row: Record<string, unknown>): Issue[] {
    const issues: Issue[] = [];
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const key = name.toLowerCase();
    if (this.records.find({}).some((rule) => rule.id !== row.id && rule.name.trim().toLowerCase() === key))
      issues.push({ field: 'name', message: errorRuleNameTaken(name) });
    const kind = (row.kind ?? 'custom') as RuleKind;
    if (kind !== 'custom') return [...issues, ...this.builtInIssues(row, kind)];
    issues.push(...this.conditionIssues(row.conditions as unknown[], typeof row.id === 'number' ? row.id : undefined));
    const message = this.resultsIssue((row.results ?? []) as unknown[]);
    if (message) issues.push({ field: 'results', message });
    return issues;
  }

  private builtInIssues(row: Record<string, unknown>, kind: BuiltInRuleKind): Issue[] {
    const issues: Issue[] = KIND_LIMITS[kind]
      .filter((key) => typeof row[key] !== 'number')
      .map((key) => ({ field: key, message: errorLimit(key) }));
    if (typeof row.exact_days === 'number' && typeof row.close_days === 'number' && row.close_days < row.exact_days)
      issues.push({ field: 'close_days', message: errorCloseBelowExact });
    const conditions = (row.conditions ?? []) as unknown[];
    if (conditions.length > 0)
      issues.push(...this.conditionIssues(conditions, typeof row.id === 'number' ? row.id : undefined));
    return issues;
  }

  private resultsIssue(results: unknown[]): string | undefined {
    if (results.length === 0) return errorNoResult;
    const keys: string[] = [];
    for (const [index, input] of results.entries()) {
      const message = this.resultIssue(input as Record<string, unknown>);
      if (message) return `Result ${index + 1}: ${message}`;
      const key = JSON.stringify(keptResult(input));
      const first = keys.indexOf(key);
      if (first >= 0) return errorResultEqual(index, first);
      keys.push(key);
    }
    return undefined;
  }

  private resultIssue(result: Record<string, unknown>): string | undefined {
    const among = (values: readonly string[], value: unknown) =>
      value == null || (typeof value === 'string' && values.includes(value));
    if (!(ruleActions as readonly unknown[]).includes(result.action)) return 'Result is required';
    if (result.action === 'ignore') return undefined;
    if (!(ruleTables as readonly unknown[]).includes(result.table)) return 'Table is required';
    if (result.table === 'expenses') {
      if (result.category_id == null) return 'Category is required';
      if (this.categories.get(Number(result.category_id)) === null)
        return `Category ${Number(result.category_id)} does not exist`;
    }
    if (result.table === 'incomes') {
      if (result.income_category_id == null) return 'Income category is required';
      if (this.incomeCategories.get(Number(result.income_category_id)) === null)
        return `Income category ${Number(result.income_category_id)} does not exist`;
    }
    if (result.table === 'taxes' && !(among(taxTypes, result.tax_type) && among(taxBases, result.tax_base)))
      return 'Tax type or base is not known';
    if (result.table === 'commissions' && !among(commissionTypes, result.commission_type))
      return 'Commission type is not known';
    if (result.table === 'transfers' && !among(ruleTransferTypes, result.transfer_type))
      return 'Transfer type is not known';
    if (result.table === 'debts') {
      if (result.debt_direction == null || result.debt_direction === '') return 'Direction is required';
      if (!among(debtDirections, result.debt_direction)) return 'Direction is not known';
      const days = result.debt_deadline_days;
      if (days != null && days !== '' && !(typeof days === 'number' && Number.isInteger(days) && days >= 0))
        return errorDeadlineDays;
    }
    return undefined;
  }

  private conditionIssues(conditions: unknown[], storedRuleId?: number): Issue[] {
    if (conditions.length === 0) return [{ field: 'conditions', message: errorNoCondition }];
    const [stored] = storedRuleId === undefined ? [] : this.records.find({ id: storedRuleId });
    const namedByStoredRule = new Set(
      (stored?.conditions ?? []).flatMap(({ field, values }) => values.map((value) => `${field}:${value}`)),
    );
    for (const [index, condition] of conditions.entries()) {
      const message =
        conditionIssue(condition, index) ?? this.missingChoice(condition as RuleCondition, index, namedByStoredRule);
      if (message) return [{ field: 'conditions', message }];
    }
    return [];
  }

  private missingChoice(
    { field, values }: RuleCondition,
    index: number,
    namedByStoredRule: Set<string>,
  ): string | undefined {
    if (field !== 'institution' && field !== 'account') return undefined;
    const exists = (id: number) =>
      namedByStoredRule.has(`${field}:${id}`) ||
      (field === 'institution' ? this.institutions.get(id) !== null : this.accounts.get(id) !== null);
    const missing = values.map(Number).find((id) => !exists(id));
    if (missing === undefined) return undefined;
    return errorConditionNotFound(index, field === 'institution' ? 'Institution' : 'Account', missing);
  }
}
