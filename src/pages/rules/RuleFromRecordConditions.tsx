import { useId } from 'react';
import type { RuleResultInput } from '@services';
import { AmountInput, Checkbox, DateField, FormStack, Select, TextButton, TextInput } from '../../components/base';
import { RANGE_OPERATORS, valueKind } from '../../components/data';
import type { ConditionFieldOption } from '../../components/data';
import { NO_VALUE_OPERATORS, conditionLine, resultOptions } from './rule-form';
import type { RuleChoices } from './rule-form';

/** A rule as `rules.similar` answers it. */
export type RuleRow = Awaited<ReturnType<typeof window.api.rules.similar>>[number];

/** A row of step 1 as the dialog holds it: its values as typed. */
export type RuleFromRecordRow = {
  field: string;
  operator: string;
  values: string[];
  primary: boolean;
  checked: boolean;
};

/** A result as the list of rules names it, as the service does: `Expense · Transport`, `Tax · military, unknown`. */
function resultLabelOf(result: RuleResultInput, choices: Partial<RuleChoices>): string {
  if (result.action === 'ignore') return 'Ignore';
  const kind = resultOptions.find((option) => option.value === result.table)?.label ?? '';
  const values: Record<string, (string | null | undefined)[]> = {
    expenses: [choices.categories?.find((category) => category.id === result.category_id)?.name],
    incomes: [choices.incomeCategories?.find((category) => category.id === result.income_category_id)?.name],
    taxes: [result.tax_type ?? 'unknown', result.tax_base ?? 'unknown'],
    commissions: [result.commission_type ?? 'unknown'],
    transfers: [result.transfer_type === 'atm' ? 'ATM' : null],
  };
  const named = (values[result.table ?? ''] ?? []).filter(Boolean).join(', ');
  return named ? `${kind} · ${named}` : kind;
}

/** A choice of the rule of step 1: its name, and what describes it, its result and its conditions. */
function RuleChoice({
  name,
  lines,
  checked,
  onCheck,
}: {
  name: string;
  lines: string[];
  checked: boolean;
  onCheck: () => void;
}) {
  const id = useId();
  return (
    // The name of the choice is that of the rule; the rest describes it.
    <label className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-subtle">
      <input
        type="radio"
        name="rule"
        checked={checked}
        onChange={onCheck}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-lines`}
        className="mt-1 size-3.5 shrink-0 cursor-pointer accent-action"
      />
      <span className="flex min-w-0 flex-col">
        <span id={`${id}-name`} className="font-body text-text">
          {name}
        </span>
        <span id={`${id}-lines`} className="font-caption flex flex-col text-text-muted">
          {lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      </span>
    </label>
  );
}

/** The input of the value of a row by its operator: a text box, a number box, a date, or a choice. */
function ValueInput({
  row,
  field,
  onChange,
}: {
  row: RuleFromRecordRow;
  field: ConditionFieldOption;
  onChange: (values: string[]) => void;
}) {
  const name = `${field.label} value`;
  const kind = valueKind(field.kind, row.operator);
  if (NO_VALUE_OPERATORS.includes(row.operator)) return null;
  const [first = '', second = first] = row.values;
  const range = RANGE_OPERATORS.includes(row.operator);
  if (kind === 'choice')
    return (
      <Select aria-label={name} value={first} onChange={(value) => onChange([value])} options={field.choices ?? []} />
    );
  if (kind === 'date')
    return range ? (
      <span className="flex flex-wrap items-center gap-2">
        <DateField aria-label={`${field.label} from`} value={first} onChange={(value) => onChange([value, second])} />
        <DateField aria-label={`${field.label} to`} value={second} onChange={(value) => onChange([first, value])} />
      </span>
    ) : (
      <DateField aria-label={name} value={first} onChange={(value) => onChange([value])} />
    );
  if (kind === 'number')
    return range ? (
      <span className="flex flex-wrap items-center gap-2">
        <AmountInput
          signed
          aria-label={`${field.label} minimum`}
          value={first}
          onChange={(value) => onChange([value, second])}
        />
        <AmountInput
          signed
          aria-label={`${field.label} maximum`}
          value={second}
          onChange={(value) => onChange([first, value])}
        />
      </span>
    ) : (
      <AmountInput signed aria-label={name} value={first} onChange={(value) => onChange([value])} />
    );
  return <TextInput aria-label={name} value={first} onChange={(value) => onChange([value])} />;
}

export type RuleFromRecordConditionsProps = {
  rows: RuleFromRecordRow[];
  /** The fields of a condition, with the choices of a choice field. */
  fields: ConditionFieldOption[];
  /** Whether the rows not shown first are shown. */
  more: boolean;
  onMore: () => void;
  onChange: (index: number, changed: Partial<RuleFromRecordRow>) => void;
  /** The rules the checked rows can be added to. */
  rules: RuleRow[];
  /** The rule picked; none for a new rule. */
  picked: number | null;
  onPick: (id: number | null) => void;
  choices: Partial<RuleChoices>;
  /** The result of the record, which a new rule has. */
  result: RuleResultInput;
  /** Whether `Don't offer this again` is checked; not shown when not given. */
  stopOffer?: boolean;
  onStopOffer: (checked: boolean) => void;
};

/**
 * Step 1 of Make a rule: a row per field of the transaction with its check, operator, and value, those not shown first
 * under Show more; the rules the checked rows can be added to and New rule; and `Don't offer this again`.
 */
export function RuleFromRecordConditions({
  rows,
  fields,
  more,
  onMore,
  onChange,
  rules,
  picked,
  onPick,
  choices,
  result,
  stopOffer,
  onStopOffer,
}: RuleFromRecordConditionsProps) {
  const shown = rows.flatMap((row, index) => (row.primary || more ? [{ row, index }] : []));
  return (
    <FormStack>
      <div role="group" aria-label="Conditions" className="flex flex-col items-start gap-2">
        <span className="font-label text-text">Conditions</span>
        {shown.map(({ row, index }) => {
          const field = fields.find((option) => option.value === row.field);
          if (!field) return null;
          return (
            <div key={row.field} className="grid w-full grid-cols-[10rem_12rem_minmax(0,1fr)] items-center gap-2">
              <Checkbox
                label={field.label}
                checked={row.checked}
                onChange={(value) => onChange(index, { checked: value })}
              />
              <Select
                aria-label={`${field.label} operator`}
                value={row.operator}
                onChange={(operator) => onChange(index, { operator })}
                options={field.operators.map((operator) => ({ value: operator, label: operator }))}
              />
              <ValueInput row={row} field={field} onChange={(values) => onChange(index, { values })} />
            </div>
          );
        })}
        {rows.some((row) => !row.primary) && (
          <TextButton onClick={onMore}>{more ? 'Show less' : 'Show more'}</TextButton>
        )}
      </div>
      <div role="radiogroup" aria-label="Rule" className="flex flex-col items-stretch gap-1">
        <span className="font-label text-text">Rule</span>
        {rules.map((rule) => (
          <RuleChoice
            key={rule.id}
            name={rule.name}
            lines={[rule.result, ...rule.conditions.map((condition) => conditionLine(condition, choices))]}
            checked={picked === rule.id}
            onCheck={() => onPick(rule.id)}
          />
        ))}
        <RuleChoice
          name="New rule"
          lines={[resultLabelOf(result, choices)]}
          checked={picked === null}
          onCheck={() => onPick(null)}
        />
      </div>
      {stopOffer !== undefined && (
        <Checkbox label="Don't offer this again" checked={stopOffer} onChange={onStopOffer} />
      )}
    </FormStack>
  );
}
