import { useRef, useState } from 'react';
import { CircleAlert, Download, Plus, Upload } from 'lucide-react';
import type {
  AccountChoice,
  CategoryDto,
  IncomeCategoryDto,
  InstitutionDto,
  Result,
  RuleFieldInfo,
  RuleInput,
  RuleResultInput,
} from '@services';
import {
  AlertDialog,
  AmountInput,
  Button,
  Dialog,
  DialogBody,
  DialogFooter,
  FormStack,
  MessageBox,
  MultiSelect,
  Switch,
  TextInput,
  ToggleGroup,
} from '../components/base';
import type { SelectOption } from '../components/base';
import {
  ConditionRowEditor,
  FilterGroup,
  LevelBadge,
  ResultCardEditor,
  startOperator,
  useSave,
  valueKind,
} from '../components/data';
import type {
  Column,
  ConditionDraft,
  ConditionFieldOption,
  PageContext,
  ResultDraft,
  ResultKind,
  ResultOptions,
  SaveErrors,
} from '../components/data';
import { classes } from '../styles/classes';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { currencyChoices } from './shared/currency-choices';
import { enumOptions } from './shared/options';
import { commissionTypeLabels, taxTypeLabels } from './fees/feeTypes';

/** A row of the table, as `rules.list` answers it. */
type RuleRow = Awaited<ReturnType<typeof window.api.rules.list>>['items'][number];

/** The level of a rule as it is listed: Choice for a rule of several results. */
type ListedLevel = RuleRow['level'];

/** The filters of the page. */
type RuleFilter = { result: ResultKind[]; level: ListedLevel[]; enabled: 'all' | 'enabled' | 'disabled' };

/** What the filters send to `rules.list`. */
type RuleQuery = { result: ResultKind[]; level: ListedLevel[]; enabled?: 'yes' | 'no' };

/** The lists the dialog of a rule picks from. */
type RuleChoices = {
  fields: RuleFieldInfo[];
  institutions: InstitutionDto[];
  accounts: AccountChoice[];
  currencies: { code: string; name: string }[];
  categories: CategoryDto[];
  incomeCategories: IncomeCategoryDto[];
};

/** What Add and Edit hold: the rule to edit, by its id, and the rule as saved. */
type RuleValues = { id?: number; rule?: RuleInput };

const resultOptions: SelectOption<ResultKind>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'ignore', label: 'Ignore' },
];

const levelOptions: SelectOption<'sure' | 'suggestion'>[] = [
  { value: 'sure', label: 'Sure' },
  { value: 'suggestion', label: 'Suggestion' },
];

const levelFilterOptions: SelectOption<ListedLevel>[] = [...levelOptions, { value: 'choice', label: 'Choice' }];

const enabledOptions: SelectOption<RuleFilter['enabled']>[] = [
  { value: 'all', label: 'All' },
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];

const taxTypeOptions = enumOptions(taxTypeLabels);
const taxBaseOptions = enumOptions({
  incomes: 'Incomes',
  investments: 'Investments',
  dividends: 'Dividends',
  unknown: 'Unknown',
});
const commissionTypeOptions = enumOptions(commissionTypeLabels);

/** A disabled rule is dimmed in every column. */
const dimmed = (row: RuleRow) => (row.enabled ? undefined : 'opacity-60');

const columns: Column<RuleRow>[] = [
  {
    id: 'name',
    header: 'Name',
    kind: 'text',
    sortable: true,
    render: (row) => <span className={classes('font-body text-heading', dimmed(row))}>{row.name}</span>,
  },
  { id: 'enabled', header: 'Enabled', kind: 'flag', sortable: true, value: (row) => row.enabled },
  {
    id: 'priority',
    header: 'Priority',
    kind: 'amount',
    sortable: true,
    render: (row) => <span className={classes('font-numeric text-heading', dimmed(row))}>{row.priority}</span>,
  },
  {
    id: 'result',
    header: 'Result',
    kind: 'text',
    sortable: true,
    render: (row) => (
      <span
        className={classes(
          'font-body',
          row.results.length === 1 && row.results[0].action === 'ignore' ? 'text-text-muted' : 'text-heading',
          dimmed(row),
        )}
      >
        {row.result}
      </span>
    ),
  },
  {
    id: 'level',
    header: 'Level',
    kind: 'text',
    sortable: true,
    render: (row) => (
      <span className={dimmed(row)}>
        <LevelBadge level={row.level} />
      </span>
    ),
  },
  {
    id: 'pending',
    header: 'Pending',
    kind: 'amount',
    sortable: true,
    render: (row) => (
      <span className={classes('font-numeric', row.pending > 0 ? 'text-heading' : 'text-text-muted', dimmed(row))}>
        {row.pending}
      </span>
    ),
  },
  {
    id: 'conflicts',
    header: 'Conflicts',
    kind: 'amount',
    sortable: true,
    render: (row) => (
      <span
        className={classes(
          'font-numeric',
          row.conflicts > 0 ? 'font-medium text-danger-text' : 'text-text-muted',
          dimmed(row),
        )}
      >
        {row.conflicts}
      </span>
    ),
  },
];

/** A condition of the dialog with the key of its card. */
type KeyedCondition = ConditionDraft & { key: number };

/** A result of the dialog with the key of its card. */
type KeyedResult = ResultDraft & { key: number };

let nextKey = 0;

/** A result of a rule as its card edits it; a new card is an expense. */
function draftOf(result?: RuleResultInput): KeyedResult {
  return {
    key: ++nextKey,
    kind: result ? (result.action === 'ignore' ? 'ignore' : (result.table ?? 'expenses')) : 'expenses',
    category: result?.category_id ? String(result.category_id) : undefined,
    incomeCategory: result?.income_category_id ? String(result.income_category_id) : undefined,
    taxType: result?.tax_type ?? 'unknown',
    taxBase: result?.tax_base ?? 'unknown',
    commissionType: result?.commission_type ?? 'unknown',
  };
}

/** A result of the dialog as `rules.create` takes it: the values of its kind only. */
function resultOf(draft: ResultDraft): RuleResultInput {
  const { kind } = draft;
  if (kind === 'ignore') return { action: 'ignore' };
  return {
    action: 'create',
    table: kind,
    ...(kind === 'expenses' && draft.category ? { category_id: Number(draft.category) } : {}),
    ...(kind === 'incomes' && draft.incomeCategory ? { income_category_id: Number(draft.incomeCategory) } : {}),
    ...(kind === 'taxes'
      ? {
          tax_type: draft.taxType as RuleResultInput['tax_type'],
          tax_base: draft.taxBase as RuleResultInput['tax_base'],
        }
      : {}),
    ...(kind === 'commissions' ? { commission_type: draft.commissionType as RuleResultInput['commission_type'] } : {}),
  };
}

/** The fields of a condition with the choices of a choice field; a deleted institution or account is `Deleted`. */
function fieldOptions(choices: Partial<RuleChoices>, conditions: ConditionDraft[]): ConditionFieldOption[] {
  const currencies = (choices.currencies ?? []).map(({ code }) => ({ value: code, label: code }));
  const lists: Record<string, SelectOption<string>[]> = {
    institution: (choices.institutions ?? []).map(({ id, name }) => ({ value: String(id), label: name })),
    account: (choices.accounts ?? []).map(({ id, label }) => ({ value: String(id), label })),
    currency: currencies,
    bank_original_currency: currencies,
    commission_currency: currencies,
    counterparty_currency: currencies,
  };
  return (choices.fields ?? []).map((field) => {
    if (field.kind !== 'choice') return field;
    const own = lists[field.value] ?? [];
    const named = conditions
      .filter((condition) => condition.field === field.value)
      .flatMap((condition) => condition.values);
    const gone = [...new Set(named)]
      .filter((value) => !own.some((option) => option.value === value))
      .map((value) => ({ value, label: 'Deleted', disabled: true }));
    return { ...field, choices: [...own, ...gone] };
  });
}

/**
 * The values of a condition as `rules.create` takes them: the values of a number operator, on any field, and ids as
 * numbers; those of a text operator as text. A value that is not a number goes as typed, so the service names the
 * condition.
 */
function valuesOf(condition: ConditionDraft, fields: readonly RuleFieldInfo[]): (string | number)[] {
  const kind = fields.find((field) => field.value === condition.field)?.kind;
  const numeric =
    (kind !== undefined && valueKind(kind, condition.operator) === 'number') ||
    condition.field === 'institution' ||
    condition.field === 'account';
  return condition.values.map((value) => {
    const number = Number(value);
    return numeric && value.trim() !== '' && Number.isFinite(number) ? number : value;
  });
}

/**
 * Add and Edit of a rule: Name and Enabled, the cards of the conditions, the cards of the results, and Level, shown
 * only with one result.
 */
function RuleDialog({
  initial,
  page,
  onSave,
  onClose,
}: {
  initial: RuleValues;
  page: PageContext<RuleChoices>;
  onSave: (values: RuleValues) => Promise<SaveErrors | null>;
  onClose: () => void;
}) {
  const rule = initial.rule;
  const fields = page.choices.fields ?? [];
  const [name, setName] = useState(rule?.name ?? '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [priority, setPriority] = useState(String(rule?.priority ?? 0));
  const [conditions, setConditions] = useState<KeyedCondition[]>(() => {
    const stored = rule?.conditions.map((condition) => ({
      key: ++nextKey,
      field: condition.field,
      operator: condition.operator,
      values: condition.values.map(String),
    }));
    if (stored?.length) return stored;
    // The dialog may open before the fields have loaded: the condition then starts as one of a description.
    const first = fields.find((field) => field.value === 'description') ?? fields[0];
    return [
      {
        key: ++nextKey,
        field: first?.value ?? 'description',
        operator: first ? startOperator(first) : 'contains',
        values: [],
      },
    ];
  });
  const [results, setResults] = useState<KeyedResult[]>(() =>
    rule?.results.length ? rule.results.map(draftOf) : [draftOf()],
  );
  const [level, setLevel] = useState<'sure' | 'suggestion'>(rule?.level ?? 'suggestion');

  const input = (): RuleInput => ({
    name,
    enabled,
    conditions: conditions.map((condition) => ({
      field: condition.field as RuleInput['conditions'][number]['field'],
      operator: condition.operator as RuleInput['conditions'][number]['operator'],
      values: valuesOf(condition, fields),
    })),
    results: results.map(resultOf),
    level,
    // An empty box is the default priority, 0; text that is no number, as a lone minus, goes as typed, and the
    // service says what it takes.
    priority: priorityOf(priority),
  });
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave({ ...initial, rule: input() }));
  const options = fieldOptions(page.choices, conditions);
  const resultChoices: ResultOptions = {
    kinds: resultOptions,
    categories: (page.choices.categories ?? []).map(({ id, name: label }) => ({ value: String(id), label })),
    incomeCategories: (page.choices.incomeCategories ?? []).map(({ id, name: label }) => ({
      value: String(id),
      label,
    })),
    taxTypes: taxTypeOptions,
    taxBases: taxBaseOptions,
    commissionTypes: commissionTypeOptions,
  };
  const changeConditions = (next: KeyedCondition[]) => {
    setConditions(next);
    clearError('conditions');
  };
  const changeResults = (next: KeyedResult[]) => {
    setResults(next);
    clearError('results');
  };
  const unseen = Object.entries(fieldErrors)
    .filter(([field, error]) => error && !['name', 'priority', 'conditions', 'results'].includes(field))
    .map(([, error]) => error);
  const top = [message, ...unseen].filter(Boolean).join('\n');

  return (
    <Dialog title={initial.id === undefined ? 'Add Rule' : 'Edit Rule'} size="wide" busy={saving} onClose={onClose}>
      <DialogBody>
        <FormStack>
          {top && <MessageBox kind="error">{top}</MessageBox>}
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <TextInput
                label="Name"
                required
                placeholder="e.g. Silpo groceries"
                value={name}
                error={fieldErrors.name}
                onChange={(value) => {
                  setName(value);
                  clearError('name');
                }}
              />
            </div>
            <div className="w-24 shrink-0">
              <AmountInput
                signed
                label="Priority"
                value={priority}
                error={fieldErrors.priority}
                onChange={(value) => {
                  setPriority(value);
                  clearError('priority');
                }}
              />
            </div>
            <span className="mt-6 inline-flex h-8.5 w-25 shrink-0 items-center gap-2">
              <Switch checked={enabled} onChange={setEnabled} aria-label="Enabled" />
              <span className="font-label text-text-muted select-none">{enabled ? 'Enabled' : 'Disabled'}</span>
            </span>
          </div>
          <div className="@container flex flex-col items-start gap-2">
            <div className="flex w-full items-baseline justify-between gap-2">
              <span className="font-label text-text">Conditions *</span>
              <span className="font-caption text-text-muted">Matches when all conditions fit</span>
            </div>
            {fieldErrors.conditions && (
              <div className="w-full">
                <MessageBox kind="error">{fieldErrors.conditions}</MessageBox>
              </div>
            )}
            {conditions.map((condition, index) => (
              <ConditionRowEditor
                key={condition.key}
                index={index}
                condition={condition}
                fields={options}
                canRemove={conditions.length > 1}
                onChange={(next) =>
                  changeConditions(conditions.map((each, at) => (at === index ? { ...next, key: each.key } : each)))
                }
                onRemove={() => changeConditions(conditions.filter((_, at) => at !== index))}
              />
            ))}
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => {
                const first = options.find((field) => field.value === 'description') ?? options[0];
                changeConditions([
                  ...conditions,
                  {
                    key: ++nextKey,
                    field: first?.value ?? 'description',
                    operator: first ? startOperator(first) : 'contains',
                    values: [],
                  },
                ]);
              }}
            >
              Add condition
            </Button>
          </div>
          <div className="flex flex-col items-start gap-2">
            <div className="flex w-full items-baseline justify-between gap-2">
              <span className="font-label text-text">Results *</span>
              <span className="font-caption text-text-muted">Several results are offered to choose from</span>
            </div>
            {fieldErrors.results && (
              <div className="w-full">
                <MessageBox kind="error">{fieldErrors.results}</MessageBox>
              </div>
            )}
            {results.map((draft, index) => (
              <ResultCardEditor
                key={draft.key}
                index={index}
                draft={draft}
                options={resultChoices}
                canRemove={results.length > 1}
                onChange={(next) =>
                  changeResults(results.map((each, at) => (at === index ? { ...next, key: each.key } : each)))
                }
                onRemove={() => changeResults(results.filter((_, at) => at !== index))}
              />
            ))}
            <Button variant="secondary" icon={Plus} onClick={() => changeResults([...results, draftOf()])}>
              Add result
            </Button>
          </div>
          {results.length === 1 && (
            <ToggleGroup label="Level" type="single" value={level} onChange={setLevel} options={levelOptions} />
          )}
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={saving} onClick={() => void save()}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** A stored rule as the dialog edits it. */
function inputOf(row: RuleRow): RuleInput {
  return {
    name: row.name,
    enabled: row.enabled,
    conditions: row.conditions,
    results: row.results.map(
      ({ action, table, category_id, income_category_id, tax_type, tax_base, commission_type }) => ({
        action,
        table,
        category_id,
        income_category_id,
        tax_type,
        tax_base,
        commission_type,
      }),
    ),
    level: row.level === 'choice' ? 'suggestion' : row.level,
    priority: row.priority,
  };
}

/** The description of the page. */
const rulesConfig = (
  reloadOn: (reload: () => void) => () => void,
): DataPageConfig<RuleRow, RuleFilter, RuleValues, ListPage<RuleRow>, RuleQuery, RuleChoices> => ({
  title: 'Classification Rules',
  recordName: 'rule',
  fileName: 'rules',
  list: (request) => window.api.rules.list(request),
  query: ({ result, level, enabled }) => ({
    result,
    level,
    ...(enabled === 'all' ? {} : { enabled: enabled === 'enabled' ? ('yes' as const) : ('no' as const) }),
  }),
  defaultSort: { column: 'name', order: 'asc' },
  columns,
  reloadOn,
  rowOpens: false,
  choices: {
    fields: () => window.api.rules.conditionFields(),
    institutions: () => window.api.institutions.choices(),
    accounts: () => window.api.accounts.choices(),
    currencies: () => currencyChoices(),
    categories: () => window.api.categories.choices(),
    incomeCategories: () => window.api.incomeCategories.choices(),
  },
  filters: {
    defaults: { result: [], level: [], enabled: 'all' },
    render: (value, onChange) => (
      <>
        <FilterGroup title="Result" changed={value.result.length > 0}>
          <MultiSelect
            aria-label="Result"
            value={value.result}
            onChange={(result) => onChange({ ...value, result })}
            options={resultOptions}
            placeholder="All results"
            allLabel="All results"
          />
        </FilterGroup>
        <FilterGroup title="Level" changed={value.level.length > 0}>
          <MultiSelect
            aria-label="Level"
            value={value.level}
            onChange={(level) => onChange({ ...value, level })}
            options={levelFilterOptions}
            placeholder="All levels"
            allLabel="All levels"
          />
        </FilterGroup>
        <FilterGroup title="Enabled" changed={value.enabled !== 'all'}>
          <ToggleGroup
            aria-label="Enabled"
            type="single"
            value={value.enabled}
            onChange={(enabled) => onChange({ ...value, enabled })}
            options={enabledOptions}
          />
        </FilterGroup>
      </>
    ),
  },
  rowName: (row) => row.name,
  fields: [],
  valuesOf: (row) => ({ id: row.id, rule: inputOf(row) }),
  dialog: ({ initial, page, onSave, onClose }) => (
    <RuleDialog initial={initial} page={page} onSave={onSave} onClose={onClose} />
  ),
  create: async ({ rule }) => (rule ? await window.api.rules.create(rule) : noRule),
  update: async (id, { rule }) => (rule ? await window.api.rules.update(id, rule) : noRule),
  batchDelete: (selection) => window.api.rules.batchDelete(selection as never),
});

/** A save without a rule: the dialog always gives one. */
/** The priority of the box of the dialog as Save sends it. */
function priorityOf(text: string): number {
  const trimmed = text.trim();
  if (trimmed === '') return 0;
  const number = Number(trimmed);
  return (Number.isFinite(number) ? number : trimmed) as number;
}

const noRule: Result<never> = { ok: false, issues: [{ message: 'No rule to save' }] };

/** The issues of a failed call as one text. */
const issuesOf = (result: Extract<Result<unknown>, { ok: false }>) =>
  result.issues.map((issue) => issue.message).join('\n');

/** What the page asks or tells after Import or Export. */
type Notice = { kind: 'replace'; text: string; names: string[] } | { kind: 'failed'; title: string; message: string };

/** Statements → Classification Rules: the rules of the user, their file, and how many pending transactions each fits. */
export function ClassificationRulesPage() {
  // What loads the rows of the page again, registered by the data page; an import calls it.
  const [reloads] = useState(() => new Set<() => void>());
  const [config] = useState(() =>
    rulesConfig((reload) => {
      reloads.add(reload);
      return () => reloads.delete(reload);
    }),
  );
  const file = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const reload = () => reloads.forEach((each) => each());

  /** Stores the rules of a file; stored names ask first and are replaced only on yes; rules not stored are shown. */
  const importText = async (text: string, replace = false) => {
    const result = await (replace ? window.api.rules.importFile(text, { replace }) : window.api.rules.importFile(text));
    if (!result.ok) return setNotice({ kind: 'failed', title: 'Import failed', message: issuesOf(result) });
    const { existing, failed, imported, replaced } = result.data;
    if (existing.length > 0) return setNotice({ kind: 'replace', text, names: existing });
    if (imported + replaced > 0) reload();
    if (failed.length === 0) return setNotice(null);
    setNotice({
      kind: 'failed',
      title: failed.length === 1 ? '1 rule was not imported' : `${failed.length} rules were not imported`,
      message: failed.map((rule) => `Rule ${rule.place} "${rule.name}": ${rule.message}`).join('\n'),
    });
  };

  const exportAll = async () => {
    const result = await window.api.rules.exportFile();
    if (!result.ok) setNotice({ kind: 'failed', title: 'Export failed', message: issuesOf(result) });
  };

  const actions = (
    <>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        aria-label="Rules file"
        className="hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          if (chosen) void chosen.text().then((text) => importText(text));
        }}
      />
      <Button variant="secondary" icon={Upload} size="wide" onClick={() => file.current?.click()}>
        Import JSON
      </Button>
      <Button variant="secondary" icon={Download} size="wide" onClick={() => void exportAll()}>
        Export JSON
      </Button>
    </>
  );

  return (
    <>
      <DataPage config={config} fileActions={actions} />
      {notice?.kind === 'replace' && (
        <AlertDialog
          tone="warning"
          icon={CircleAlert}
          title={notice.names.length === 1 ? 'Replace 1 rule?' : `Replace ${notice.names.length} rules?`}
          onClose={() => setNotice(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setNotice(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => void importText(notice.text, true)}>
                Replace
              </Button>
            </>
          }
        >
          <p>The file has rules of these names, which are stored:</p>
          <p>{notice.names.join(', ')}</p>
        </AlertDialog>
      )}
      {notice?.kind === 'failed' && (
        <AlertDialog
          tone="danger"
          icon={CircleAlert}
          title={notice.title}
          onClose={() => setNotice(null)}
          actions={
            <Button variant="primary" onClick={() => setNotice(null)}>
              OK
            </Button>
          }
        >
          <p className="whitespace-pre-line">{notice.message}</p>
        </AlertDialog>
      )}
    </>
  );
}
