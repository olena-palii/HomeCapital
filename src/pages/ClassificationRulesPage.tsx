import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Download, Lock, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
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
  Checkbox,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormStack,
  MessageBox,
  MultiSelect,
  RowIconButton,
  Select,
  StatusBadge,
  Switch,
  TextInput,
  Toast,
  ToggleGroup,
  Tooltip,
} from '../components/base';
import type { SelectOption, ToastTone } from '../components/base';
import {
  ConditionRowEditor,
  FilterGroup,
  LevelBadge,
  NUMBER_OPERATORS,
  RANGE_OPERATORS,
  ResultCardEditor,
  RuleLinesSection,
  RuleMatchesSection,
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
  RuleMatchItem,
  SaveErrors,
} from '../components/data';
import { countOf } from '../format/formatters';
import { usePageLinks } from './data/relations';
import { classes } from '../styles/classes';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { currencyChoices } from './shared/currency-choices';
import { enumOptions } from './shared/options';
import { commissionTypeLabels, taxTypeLabels } from './fees/feeTypes';
import { approvedText } from './transactions/links';

/** A row of the table, as `rules.list` answers it. */
type RuleRow = Awaited<ReturnType<typeof window.api.rules.list>>['items'][number];

/** The level of a rule as it is listed: Choice for a rule of several results. */
type ListedLevel = RuleRow['level'];

/** The type of a rule as the filter Type picks it: a built-in rule or a rule of the user. */
type RuleType = 'builtin' | 'custom';

/** What the save of a rule sends. */
type RuleChanges = Parameters<typeof window.api.proposals.saveRule>[1];

/** The filters of the page. */
type RuleFilter = {
  result: ResultKind[];
  level: ListedLevel[];
  enabled: 'all' | 'enabled' | 'disabled';
  type: 'all' | RuleType;
};

/** What the filters send to `rules.list`. */
type RuleQuery = { result: ResultKind[]; level: ListedLevel[]; enabled?: 'yes' | 'no'; kind?: RuleType[] };

/** The kind of a built-in rule. */
type BuiltInKind = Exclude<RuleRow['kind'], 'custom' | 'vacation'>;

/** A built-in rule as its dialog edits it: what it shows and what Save sends. */
type BuiltInValues = {
  kind: BuiltInKind;
  name: string;
  result: string;
  enabled: boolean;
  auto_approve: boolean;
  priority: number;
  exact_days: number | null;
  close_days: number | null;
  close_percent: number | null;
  conditions: RuleInput['conditions'];
};

/** The lists the dialog of a rule picks from. */
type RuleChoices = {
  fields: RuleFieldInfo[];
  institutions: InstitutionDto[];
  accounts: AccountChoice[];
  currencies: { code: string; name: string }[];
  categories: CategoryDto[];
  incomeCategories: IncomeCategoryDto[];
};

/** A period of Vacations: a first and a last date. */
type Period = RuleRow['periods'][number];

/** Vacations as its dialog edits it: what it shows and what Save sends. */
type VacationValues = {
  name: string;
  enabled: boolean;
  category_id: number | null;
  category_ids: number[];
  periods: Period[];
  conditions: RuleInput['conditions'];
};

/**
 * What Add and Edit hold: the rule to edit, by its id, and the rule as saved; a built-in rule or Vacations as its
 * dialog edits it.
 */
type RuleValues = { id?: number; rule?: RuleInput; builtIn?: BuiltInValues; vacation?: VacationValues };

const resultOptions: SelectOption<ResultKind>[] = [
  { value: 'expenses', label: 'Expense' },
  { value: 'incomes', label: 'Income' },
  { value: 'taxes', label: 'Tax' },
  { value: 'commissions', label: 'Commission' },
  { value: 'dividends', label: 'Dividend' },
  { value: 'transfers', label: 'Transfer' },
  { value: 'investments', label: 'Investment' },
  { value: 'crypto_investments', label: 'Crypto Investment' },
  { value: 'ignore', label: 'Ignore' },
];

const transferTypeOptions: SelectOption<string>[] = [
  { value: 'transfer', label: 'Transfer' },
  { value: 'atm', label: 'ATM' },
];

const typeOptions: SelectOption<RuleFilter['type']>[] = [
  { value: 'all', label: 'All' },
  { value: 'builtin', label: 'Built-in' },
  { value: 'custom', label: 'Custom' },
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
    render: (row) => (
      <span className={classes('inline-flex items-center gap-1.5 font-body text-heading', dimmed(row))}>
        {row.name}
        {row.kind !== 'custom' && (
          <Tooltip content="Built-in rule">
            <span role="img" aria-label="Built-in rule" className="inline-flex text-text-muted">
              <Lock className="size-3.5" aria-hidden />
            </span>
          </Tooltip>
        )}
      </span>
    ),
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
      <span className={dimmed(row)}>{row.level === 'match' ? 'By match' : <LevelBadge level={row.level} />}</span>
    ),
  },
  {
    id: 'auto_approve',
    header: 'Auto Approval',
    kind: 'flag',
    sortable: true,
    // Only a rule that has it is marked.
    value: (row) => row.auto_approve || null,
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
    transferType: result?.transfer_type ?? 'transfer',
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
    ...(kind === 'transfers' ? { transfer_type: draft.transferType as RuleResultInput['transfer_type'] } : {}),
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

/** The checkbox that lets a rule approve without asking, with a line of what it approves or, disabled, of who may. */
function AutoApprovalField({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Checkbox label="Enable auto approval" checked={checked} disabled={disabled} onChange={onChange} />
      <p className="font-caption text-text-muted">
        {disabled ? 'Only for a Sure level.' : 'Sure matches are approved without asking.'}
      </p>
    </div>
  );
}

/**
 * Add and Edit of a rule: Name and Enabled, Level, a disabled Suggestion with several results, with Enable auto
 * approval beside it, off and disabled for anything but the level Sure, the cards of the conditions, and the cards of the results.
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
  const [autoApprove, setAutoApprove] = useState(rule?.auto_approve ?? false);
  // A rule of several results is kept as a Suggestion.
  const several = results.length > 1;
  const shownLevel = several ? 'suggestion' : level;

  const input = (): RuleInput => ({
    name,
    enabled,
    conditions: conditions.map((condition) => ({
      field: condition.field as RuleInput['conditions'][number]['field'],
      operator: condition.operator as RuleInput['conditions'][number]['operator'],
      values: valuesOf(condition, fields),
    })),
    results: results.map(resultOf),
    level: shownLevel,
    auto_approve: autoApprove,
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
    transferTypes: transferTypeOptions,
  };
  const changeConditions = (next: KeyedCondition[]) => {
    setConditions(next);
    clearError('conditions');
  };
  const changeResults = (next: KeyedResult[]) => {
    setResults(next);
    if (next.length !== 1) setAutoApprove(false);
    clearError('results');
  };
  const changeLevel = (next: 'sure' | 'suggestion') => {
    setLevel(next);
    if (next !== 'sure') setAutoApprove(false);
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
          <div className="flex items-start gap-6">
            <ToggleGroup
              label="Level"
              type="single"
              value={shownLevel}
              onChange={changeLevel}
              options={levelOptions.map((option) => ({ ...option, disabled: several }))}
            />
            {/* The checkbox with its line is centered on the buttons of Level, which are under its label. */}
            <div className="mt-5">
              <AutoApprovalField checked={autoApprove} disabled={shownLevel !== 'sure'} onChange={setAutoApprove} />
            </div>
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

/** The stored conditions of a rule as the cards of a dialog edit them. */
const keyedOf = (conditions: RuleInput['conditions']): KeyedCondition[] =>
  conditions.map((condition) => ({
    key: ++nextKey,
    field: condition.field,
    operator: condition.operator,
    values: condition.values.map(String),
  }));

/** The conditions of the cards as Save sends them. */
const sentConditions = (conditions: KeyedCondition[], fields: readonly RuleFieldInfo[]): RuleInput['conditions'] =>
  conditions.map((condition) => ({
    field: condition.field as RuleInput['conditions'][number]['field'],
    operator: condition.operator as RuleInput['conditions'][number]['operator'],
    values: valuesOf(condition, fields),
  }));

/** Conditions (optional) of the dialog of a built-in rule: a card each, every one removable, and Add condition. */
function OptionalConditions({
  conditions,
  options,
  error,
  onChange,
}: {
  conditions: KeyedCondition[];
  options: ConditionFieldOption[];
  error?: string;
  onChange: (conditions: KeyedCondition[]) => void;
}) {
  return (
    <div className="@container flex flex-col items-start gap-2">
      <span className="font-label text-text">Conditions (optional)</span>
      {error && (
        <div className="w-full">
          <MessageBox kind="error">{error}</MessageBox>
        </div>
      )}
      {conditions.map((condition, index) => (
        <ConditionRowEditor
          key={condition.key}
          index={index}
          condition={condition}
          fields={options}
          canRemove
          onChange={(next) =>
            onChange(conditions.map((each, at) => (at === index ? { ...next, key: each.key } : each)))
          }
          onRemove={() => onChange(conditions.filter((_, at) => at !== index))}
        />
      ))}
      <Button
        variant="secondary"
        icon={Plus}
        onClick={() => {
          const first = options.find((field) => field.value === 'description') ?? options[0];
          onChange([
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
  );
}

/** What the dialog of each built-in rule shows of its matches: the limits it takes and the lines of the rest. */
const BUILT_IN_SHAPES: Record<
  BuiltInKind,
  {
    exact: { days: boolean; line?: string };
    close: { days: boolean; percent?: string; line?: string };
    /** A line about both matches. */
    both?: string;
    /** A close match of a transfer is Sure on a named account: the dialog says so, and the details name no level. */
    unleveled?: boolean;
  }
> = {
  transfer: {
    exact: { days: true, line: 'the same, or the amount the other side names' },
    close: { days: true, percent: 'Amount within' },
    unleveled: true,
  },
  cash: {
    exact: { days: true, line: 'the same, or the amount the other side names' },
    close: { days: true, percent: 'Amount within' },
    unleveled: true,
  },
  refund: {
    exact: { days: true, line: 'the amount of the purchase' },
    close: { days: true, line: 'not above it' },
  },
  commission: {
    exact: {
      days: false,
      line: 'the commission kept on the operation, of the same row of the statement or of the same day',
    },
    close: { days: true, percent: 'Not above' },
  },
  tax: { exact: { days: true }, close: { days: true }, both: 'The same asset' },
};

/** A built-in rule of the table as its dialog edits it. */
function builtInOf(row: RuleRow): BuiltInValues {
  return {
    kind: row.kind as BuiltInKind,
    name: row.name,
    result: row.result,
    enabled: row.enabled,
    auto_approve: row.auto_approve,
    priority: row.priority,
    exact_days: row.exact_days,
    close_days: row.close_days,
    close_percent: row.close_percent,
    conditions: row.conditions,
  };
}

/** What Save of a built-in rule sends: its enabled, auto approval, priority, the limits of its kind, and its conditions. */
function builtInPatch(values: BuiltInValues) {
  const shape = BUILT_IN_SHAPES[values.kind];
  return {
    enabled: values.enabled,
    auto_approve: values.auto_approve,
    priority: values.priority,
    ...(shape.exact.days ? { exact_days: values.exact_days } : {}),
    ...(shape.close.days ? { close_days: values.close_days } : {}),
    ...(shape.close.percent ? { close_percent: values.close_percent } : {}),
    conditions: values.conditions,
  };
}

/** A whole number of a box as Save sends it: as typed when it is no number, for the service to answer. */
function wholeOf(text: string): number {
  const trimmed = text.trim();
  const number = Number(trimmed);
  return (trimmed !== '' && Number.isFinite(number) ? number : trimmed) as number;
}

/** A section of the dialog of a built-in rule: its name over a card with its fixed Level, what is beside it, and its limits. */
function MatchSection({
  title,
  level,
  beside,
  children,
}: {
  title: string;
  level: 'sure' | 'suggestion';
  beside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <span className="font-label text-text">{title}</span>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-muted p-3">
        <div className="flex items-start gap-6">
          <ToggleGroup
            label="Level"
            type="single"
            value={level}
            onChange={() => undefined}
            options={levelOptions
              .filter((option) => option.value === level)
              .map((option) => ({ ...option, disabled: true }))}
          />
          {beside}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Edit of a built-in rule: Priority and Enabled, its fixed result, the limits of its exact match, with Enable auto
 * approval beside its Level, and of its close match, and its conditions, none needed. Its name and its result never change.
 */
function BuiltInRuleDialog({
  initial,
  values,
  page,
  onSave,
  onClose,
}: {
  initial: RuleValues;
  values: BuiltInValues;
  page: PageContext<RuleChoices>;
  onSave: (values: RuleValues) => Promise<SaveErrors | null>;
  onClose: () => void;
}) {
  const shape = BUILT_IN_SHAPES[values.kind];
  const fields = page.choices.fields ?? [];
  const [enabled, setEnabled] = useState(values.enabled);
  const [autoApprove, setAutoApprove] = useState(values.auto_approve);
  const [priority, setPriority] = useState(String(values.priority));
  const [exactDays, setExactDays] = useState(String(values.exact_days ?? ''));
  const [closeDays, setCloseDays] = useState(String(values.close_days ?? ''));
  const [closePercent, setClosePercent] = useState(String(values.close_percent ?? ''));
  const [conditions, setConditions] = useState<KeyedCondition[]>(() => keyedOf(values.conditions));
  const saved = (): BuiltInValues => ({
    ...values,
    enabled,
    auto_approve: autoApprove,
    priority: priorityOf(priority),
    exact_days: shape.exact.days ? wholeOf(exactDays) : null,
    close_days: shape.close.days ? wholeOf(closeDays) : null,
    close_percent: shape.close.percent ? wholeOf(closePercent) : null,
    conditions: sentConditions(conditions, fields),
  });
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave({ ...initial, builtIn: saved() }));
  const options = fieldOptions(page.choices, conditions);
  const changeConditions = (next: KeyedCondition[]) => {
    setConditions(next);
    clearError('conditions');
  };
  const days = (label: string, value: string, field: string, set: (value: string) => void, unit?: string) => (
    <div className="flex items-start gap-2">
      <div className="w-32">
        <AmountInput
          label={label}
          value={value}
          error={fieldErrors[field]}
          onChange={(next) => {
            set(next);
            clearError(field);
          }}
        />
      </div>
      {unit && <span className="mt-8 font-body text-text-muted">{unit}</span>}
    </div>
  );
  const line = (label: string, text: string) => (
    <div className="flex items-baseline gap-3">
      <span className="w-28 shrink-0 font-label text-text">{label}</span>
      <span className="font-body text-text-muted">{text}</span>
    </div>
  );
  /** What the amounts of a match compare, under its label as the value of a box is. */
  const amount = (text: string) => (
    <div className="flex flex-col gap-1">
      <span className="font-label text-text">Amount</span>
      <span className="font-body text-text-muted">{text}</span>
    </div>
  );
  const unseen = Object.entries(fieldErrors)
    .filter(
      ([field, error]) =>
        error && !['priority', 'exact_days', 'close_days', 'close_percent', 'conditions'].includes(field),
    )
    .map(([, error]) => error);
  const top = [message, ...unseen].filter(Boolean).join('\n');

  return (
    <Dialog title={values.name} size="wide" busy={saving} onClose={onClose}>
      <DialogBody>
        <FormStack>
          {top && <MessageBox kind="error">{top}</MessageBox>}
          <div className="flex items-start gap-3">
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
          {line('Result', values.result)}
          {shape.both && line('Match', shape.both)}
          <MatchSection
            title="Exact match"
            level="sure"
            beside={
              <div className="mt-5">
                <AutoApprovalField checked={autoApprove} onChange={setAutoApprove} />
              </div>
            }
          >
            {shape.exact.days && days('Within days', exactDays, 'exact_days', setExactDays)}
            {shape.exact.line && amount(shape.exact.line)}
          </MatchSection>
          <MatchSection
            title="Close match"
            level="suggestion"
            beside={shape.unleveled && <p className="mt-7.5 font-caption text-text-muted">Sure on a named account.</p>}
          >
            <div className="flex items-start gap-3">
              {shape.close.days && days('Within days', closeDays, 'close_days', setCloseDays)}
              {shape.close.percent && days(shape.close.percent, closePercent, 'close_percent', setClosePercent, '%')}
            </div>
            {shape.close.line && amount(shape.close.line)}
            {values.kind === 'commission' && conditions.length === 0 && (
              <span className="font-caption text-text-muted">A close match needs a condition</span>
            )}
          </MatchSection>
          <OptionalConditions
            conditions={conditions}
            options={options}
            error={fieldErrors.conditions}
            onChange={changeConditions}
          />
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

/** A period as a line names it: `2027-07-01 to 2027-07-14`. */
const periodLine = (period: Period) => `${period.date_from} to ${period.date_to}`;

/** The periods with the latest first date first, as the service lists them. */
const latestFirst = (periods: Period[]) => [...periods].sort((a, b) => b.date_from.localeCompare(a.date_from));

/** Vacations of the table as its dialog edits it. */
function vacationOf(row: RuleRow): VacationValues {
  return {
    name: row.name,
    enabled: row.enabled,
    category_id: row.results[0]?.category_id ?? null,
    category_ids: row.vacation_category_ids,
    periods: row.periods,
    conditions: row.conditions,
  };
}

/** What Save of Vacations sends: its enabled, result category, categories, periods, and conditions. */
function vacationPatch({ enabled, category_id, category_ids, periods, conditions }: VacationValues) {
  return { enabled, category_id, category_ids, periods, conditions };
}

/**
 * Edit of Vacations: Enabled, the category of its result, the categories of expenses it applies to, its dates, the
 * latest first, a period not saved yet with the badge New, and its conditions, none needed. It has no priority and no
 * matches.
 */
function VacationsDialog({
  initial,
  values,
  page,
  onSave,
  onClose,
}: {
  initial: RuleValues;
  values: VacationValues;
  page: PageContext<RuleChoices>;
  onSave: (values: RuleValues) => Promise<SaveErrors | null>;
  onClose: () => void;
}) {
  const fields = page.choices.fields ?? [];
  const categories = (page.choices.categories ?? []).map(({ id, name }) => ({ value: String(id), label: name }));
  const [enabled, setEnabled] = useState(values.enabled);
  const [category, setCategory] = useState(values.category_id === null ? '' : String(values.category_id));
  const [chosen, setChosen] = useState(() => values.category_ids.map(String));
  const [periods, setPeriods] = useState(() => latestFirst(values.periods));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [conditions, setConditions] = useState<KeyedCondition[]>(() => keyedOf(values.conditions));
  const saved = (): VacationValues => ({
    ...values,
    enabled,
    category_id: category === '' ? null : Number(category),
    category_ids: chosen.map(Number).sort((a, b) => a - b),
    periods,
    conditions: sentConditions(conditions, fields),
  });
  const { saving, fieldErrors, message, save, clearError } = useSave(() => onSave({ ...initial, vacation: saved() }));
  const options = fieldOptions(page.choices, conditions);
  // A period is new while no stored period has its dates.
  const stored = new Set(values.periods.map(periodLine));
  const changePeriods = (next: Period[]) => {
    setPeriods(latestFirst(next));
    clearError('periods');
  };
  const unseen = Object.entries(fieldErrors)
    .filter(([field, error]) => error && !['category_id', 'category_ids', 'periods', 'conditions'].includes(field))
    .map(([, error]) => error);
  const top = [message, ...unseen].filter(Boolean).join('\n');

  return (
    <Dialog title={values.name} size="wide" busy={saving} onClose={onClose}>
      <DialogBody>
        <FormStack>
          {top && <MessageBox kind="error">{top}</MessageBox>}
          <span className="inline-flex h-8.5 items-center gap-2">
            <Switch checked={enabled} onChange={setEnabled} aria-label="Enabled" />
            <span className="font-label text-text-muted select-none">{enabled ? 'Enabled' : 'Disabled'}</span>
          </span>
          <Select
            label="Result category"
            value={category}
            error={fieldErrors.category_id}
            onChange={(value) => {
              setCategory(value);
              clearError('category_id');
            }}
            options={[{ value: '', label: 'No category' }, ...categories]}
          />
          <div role="group" aria-label="Categories" className="flex flex-col items-start gap-1">
            <span className="font-label text-text">Categories</span>
            <MultiSelect
              value={chosen}
              onChange={(value) => {
                setChosen(value);
                clearError('category_ids');
              }}
              options={categories}
              placeholder="No categories"
              allLabel="All categories"
            />
            {fieldErrors.category_ids && <span className="font-caption text-error">{fieldErrors.category_ids}</span>}
          </div>
          <div role="group" aria-label="Dates" className="flex flex-col items-start gap-2">
            <div className="flex items-end gap-3">
              <DateField label="First date" value={from} onChange={setFrom} />
              <DateField label="Last date" value={to} onChange={setTo} />
              <Button
                variant="secondary"
                icon={Plus}
                disabled={from.length < 10 || to.length < 10}
                onClick={() => {
                  changePeriods([...periods, { date_from: from, date_to: to }]);
                  setFrom('');
                  setTo('');
                }}
              >
                Add
              </Button>
            </div>
            {fieldErrors.periods && <span className="font-caption text-error">{fieldErrors.periods}</span>}
            {periods.length > 0 && (
              <ul aria-label="Dates" className="flex flex-col gap-1">
                {periods.map((period, index) => (
                  <li key={`${periodLine(period)}-${index}`} className="group flex items-center gap-2">
                    <span className="font-numeric text-text">{periodLine(period)}</span>
                    {!stored.has(periodLine(period)) && (
                      <StatusBadge kind="success" variant="soft" icon={Plus} label="New" />
                    )}
                    <RowIconButton
                      icon={Trash2}
                      label={`Remove ${periodLine(period)}`}
                      onClick={() => changePeriods(periods.filter((_, at) => at !== index))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <OptionalConditions
            conditions={conditions}
            options={options}
            error={fieldErrors.conditions}
            onChange={(next) => {
              setConditions(next);
              clearError('conditions');
            }}
          />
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

/**
 * A condition as a line of the details, as the reason of a proposal says it: `Description contains "SILPO"`,
 * `Institution is one of "Monobank"`, `Amount between -50 and -40`. Text and choices are quoted; a deleted
 * institution or account is `Deleted`.
 */
function conditionLine(condition: RuleRow['conditions'][number], choices: Partial<RuleChoices>): string {
  const field = choices.fields?.find((each) => each.value === condition.field);
  const kind = field?.kind;
  const numeric = (kind === 'text' || kind === 'number') && NUMBER_OPERATORS.includes(condition.operator);
  const names =
    condition.field === 'institution'
      ? new Map((choices.institutions ?? []).map(({ id, name }) => [id, name]))
      : condition.field === 'account'
        ? new Map((choices.accounts ?? []).map(({ id, label }) => [id, label]))
        : undefined;
  const values = condition.values.map((value) => {
    if (numeric || kind === 'date') return String(value);
    const named = names ? names.get(Number(value)) : String(value);
    return named === undefined ? 'Deleted' : `"${named}"`;
  });
  const text = RANGE_OPERATORS.includes(condition.operator) ? values.join(' and ') : values.join(', ');
  return [field?.label ?? condition.field, condition.operator, text].filter((part) => part !== '').join(' ');
}

/** `Within 1 day`, `Within 3 days`. */
const withinDays = (days: number | null) => `Within ${days ?? 0} ${days === 1 ? 'day' : 'days'}`;

/** The exact and the close match of a built-in rule as the cards of its details: the limits and lines of its kind. */
function matchesOf(row: RuleRow): RuleMatchItem[] {
  const shape = BUILT_IN_SHAPES[row.kind as BuiltInKind];
  return [
    {
      label: 'Exact match',
      ...(shape.unleveled ? {} : { level: 'sure' as const }),
      lines: [
        ...(shape.both ? [shape.both] : []),
        ...(shape.exact.days ? [withinDays(row.exact_days)] : []),
        ...(shape.exact.line ? [`Amount: ${shape.exact.line}`] : []),
      ],
    },
    {
      label: 'Close match',
      ...(shape.unleveled ? {} : { level: 'suggestion' as const }),
      lines: [
        ...(shape.both ? [shape.both] : []),
        ...(shape.close.days ? [withinDays(row.close_days)] : []),
        ...(shape.close.percent ? [`${shape.close.percent} ${row.close_percent ?? 0} %`] : []),
        ...(shape.close.line ? [`Amount: ${shape.close.line}`] : []),
      ],
    },
  ];
}

/**
 * The sections of the details of a rule, under its values and its buttons: Conditions, a line each, then Results, a
 * line each, or Matches of a built-in rule, a card each; of Vacations Result, Categories, Dates, and Conditions.
 */
function RuleSections({ row, choices }: { row: RuleRow; choices: Partial<RuleChoices> }) {
  const conditions = row.conditions.map((condition) => conditionLine(condition, choices));
  if (row.kind === 'vacation') {
    const names = new Map((choices.categories ?? []).map(({ id, name }) => [id, name]));
    return (
      <>
        <RuleLinesSection title="Result" emptyText="No category" lines={row.results.map((result) => result.label)} />
        <RuleLinesSection
          title="Categories"
          emptyText="No categories"
          lines={row.vacation_category_ids.map((id) => names.get(id) ?? 'Deleted')}
        />
        <RuleLinesSection title="Dates" emptyText="No dates" lines={row.periods.map(periodLine)} />
        <RuleLinesSection title="Conditions" emptyText="No conditions" lines={conditions} />
      </>
    );
  }
  return (
    <>
      <RuleLinesSection title="Conditions" emptyText="No conditions" lines={conditions} />
      {row.kind === 'custom' ? (
        <RuleLinesSection title="Results" emptyText="No results" lines={row.results.map((result) => result.label)} />
      ) : (
        <RuleMatchesSection matches={matchesOf(row)} />
      )}
    </>
  );
}

/** A stored rule as the dialog edits it. */
function inputOf(row: RuleRow): RuleInput {
  return {
    name: row.name,
    enabled: row.enabled,
    conditions: row.conditions,
    results: row.results.map(
      ({ action, table, category_id, income_category_id, tax_type, tax_base, commission_type, transfer_type }) => ({
        action,
        table,
        category_id,
        income_category_id,
        tax_type,
        tax_base,
        commission_type,
        transfer_type,
      }),
    ),
    level: row.level === 'sure' ? 'sure' : 'suggestion',
    auto_approve: row.auto_approve,
    priority: row.priority,
  };
}

/** Stores a rule, a new one without an id, once the user confirmed what it approves. */
type SaveRule = (id: number | null, values: RuleChanges) => Promise<Result<RuleRow>>;

/**
 * The description of the page.
 * @param reloadOn - registers what loads the rows again.
 * @param saveRule - the save of every dialog.
 */
const rulesConfig = (
  reloadOn: (reload: () => void) => () => void,
  saveRule: SaveRule,
): DataPageConfig<RuleRow, RuleFilter, RuleValues, ListPage<RuleRow>, RuleQuery, RuleChoices> => ({
  title: 'Classification Rules',
  recordName: 'rule',
  fileName: 'rules',
  list: (request) => window.api.rules.list(request),
  query: ({ result, level, enabled, type }) => ({
    result,
    level,
    ...(enabled === 'all' ? {} : { enabled: enabled === 'enabled' ? ('yes' as const) : ('no' as const) }),
    ...(type === 'all' ? {} : { kind: [type] }),
  }),
  // No sort of its own: the page opens in the order of the service, the built-in rules first.
  columns,
  reloadOn,
  details: { extra: (row, page) => <RuleSections row={row} choices={page.choices} /> },
  choices: {
    fields: () => window.api.rules.conditionFields(),
    institutions: () => window.api.institutions.choices(),
    accounts: () => window.api.accounts.choices(),
    currencies: () => currencyChoices(),
    categories: () => window.api.categories.choices(),
    incomeCategories: () => window.api.incomeCategories.choices(),
  },
  filters: {
    defaults: { result: [], level: [], enabled: 'all', type: 'all' },
    render: (value, onChange) => (
      <>
        <FilterGroup title="Type" changed={value.type !== 'all'}>
          <ToggleGroup
            aria-label="Type"
            type="single"
            value={value.type}
            onChange={(type) => onChange({ ...value, type })}
            options={typeOptions}
          />
        </FilterGroup>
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
  valuesOf: (row) =>
    row.kind === 'custom'
      ? { id: row.id, rule: inputOf(row) }
      : row.kind === 'vacation'
        ? { id: row.id, vacation: vacationOf(row) }
        : { id: row.id, builtIn: builtInOf(row) },
  dialog: ({ initial, page, onSave, onClose }) =>
    initial.vacation ? (
      <VacationsDialog initial={initial} values={initial.vacation} page={page} onSave={onSave} onClose={onClose} />
    ) : initial.builtIn ? (
      <BuiltInRuleDialog initial={initial} values={initial.builtIn} page={page} onSave={onSave} onClose={onClose} />
    ) : (
      <RuleDialog initial={initial} page={page} onSave={onSave} onClose={onClose} />
    ),
  create: async ({ rule }) => (rule ? await saveRule(null, rule) : noRule),
  update: async (id, { rule, builtIn, vacation }) => {
    if (vacation) return await saveRule(id, vacationPatch(vacation));
    if (builtIn) return await saveRule(id, builtInPatch(builtIn));
    return rule ? await saveRule(id, rule) : noRule;
  },
  batchDelete: (selection) => window.api.rules.batchDelete(selection as never),
  deletable: (row) => row.kind === 'custom',
});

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

/** The answer of a save the user went back from: it failed with nothing to say, so its dialog stays as it was. */
const notSaved: Result<never> = { ok: false, issues: [] };

/**
 * A save that waits for the user: how many transactions it would approve and ignore, and how many approved ones
 * Vacations would put back on Pending.
 */
type Question = { approves: number; ignores: number; reviews: number; answer: (confirmed: boolean) => void };

/** Asks before the save of Vacations that puts approved transactions back on Pending, over its dialog. */
function ReviewOnSaveDialog({ question, saving }: { question: Question; saving: boolean }) {
  const { reviews, answer } = question;
  return (
    <AlertDialog
      tone="warning"
      icon={CircleAlert}
      title={`Move ${countOf(reviews, 'transaction')} to Pending?`}
      onClose={() => answer(false)}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={() => answer(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => answer(true)} disabled={saving}>
            {saving ? 'Saving...' : 'Save and Move'}
          </Button>
        </>
      }
    >
      <p>
        Saving Vacations puts {countOf(reviews, 'approved transaction')} back on Pending to choose their category again.
        Their expenses stay as they are.
      </p>
    </AlertDialog>
  );
}

/** Asks before the save of a rule that approves transactions on Pending, over the dialog of the rule. */
function ApproveOnSaveDialog({ question, saving }: { question: Question; saving: boolean }) {
  const { approves, ignores, answer } = question;
  if (question.reviews > 0) return <ReviewOnSaveDialog question={question} saving={saving} />;
  return (
    <AlertDialog
      tone="warning"
      icon={CircleAlert}
      title={`Approve ${countOf(approves + ignores, 'transaction')}?`}
      onClose={() => answer(false)}
      busy={saving}
      actions={
        <>
          <Button variant="secondary" onClick={() => answer(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => answer(true)} disabled={saving}>
            {saving ? 'Saving...' : 'Save and Approve'}
          </Button>
        </>
      }
    >
      <p>
        This rule has auto approval. Saving it {approves > 0 ? 'approves' : 'ignores'}{' '}
        {countOf(approves > 0 ? approves : ignores, 'pending transaction')} now.
      </p>
      {approves > 0 && ignores > 0 && <p>It ignores {countOf(ignores, 'pending transaction')}.</p>}
    </AlertDialog>
  );
}

/** What the page asks or tells after Import or Export. */
type Notice = { kind: 'replace'; text: string; names: string[] } | { kind: 'failed'; title: string; message: string };

/** Statements → Classification Rules: the rules of the user, their file, and how many pending transactions each fits. */
export function ClassificationRulesPage() {
  // What loads the rows of the page again, registered by the data page; an import calls it.
  const [reloads] = useState(() => new Set<() => void>());
  const [question, setQuestion] = useState<Question | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: ToastTone;
    icon: LucideIcon;
    /** Opens Reconciliation, where the transactions went. */
    open?: boolean;
    key: number;
  } | null>(null);
  const links = usePageLinks();

  /**
   * Saves a rule; when that would approve transactions on Pending, or put approved ones back on it, asks first, with
   * the dialog of the rule still open behind. A refusal goes to that dialog. A toast says what the save approved, or how many approved transactions
   * Vacations put back on Pending.
   */
  const saveRule: SaveRule = async (id, values) => {
    const first = await window.api.proposals.saveRule(id, values);
    if (!first.ok) return first;
    if (first.data.saved) return { ok: true, data: first.data.rule };
    const { approves, ignores, reviews } = first.data;
    try {
      const confirmed = await new Promise<boolean>((answer) => setQuestion({ approves, ignores, reviews, answer }));
      if (!confirmed) return notSaved;
      setSaving(true);
      const result = await window.api.proposals.saveRule(id, values, { confirmed: true });
      if (!result.ok) return result;
      // A confirmed save always stores the rule.
      if (!result.data.saved) return notSaved;
      const { rule, auto_approved: done } = result.data;
      if (result.data.reviews > 0)
        setToast({
          message: `${countOf(result.data.reviews, 'transaction')} moved to Pending`,
          tone: 'warning',
          icon: RotateCcw,
          open: true,
          key: Date.now(),
        });
      else if (done)
        setToast({
          message: approvedText({ ...done, left: 0 }),
          ...(done.failed > 0 ? { tone: 'warning', icon: CircleAlert } : { tone: 'success', icon: CircleCheck }),
          key: Date.now(),
        });
      return { ok: true, data: rule };
    } finally {
      setSaving(false);
      setQuestion(null);
    }
  };
  const [config] = useState(() =>
    rulesConfig((reload) => {
      reloads.add(reload);
      return () => reloads.delete(reload);
    }, saveRule),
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
      {question && <ApproveOnSaveDialog question={question} saving={saving} />}
      {toast && (
        <Toast
          key={toast.key}
          tone={toast.tone}
          icon={toast.icon}
          message={toast.message}
          action={
            toast.open
              ? { label: 'Open', onClick: () => links.open({ page: 'data/reconciliation', filters: {} }) }
              : undefined
          }
          onClose={() => setToast(null)}
        />
      )}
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
