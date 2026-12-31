import { autoMap, autoMapMode, columnIndex } from '../../../csv';
import { calculationStartingWith, formulaText, isCalculated, namedCalculation } from './calculation';
import type { ColumnCalculations, Operation } from './calculation';
import type { WizardField } from './MapStep';
import type {
  AmountSign,
  Calculations,
  ColumnFilter,
  CommissionPayer,
  FieldGroup,
  FixedValues,
  FormatFilter,
  FormatStep,
  ImportMode,
  Mapping,
  StepRows,
} from '../../../csv';

export type StepSetup = {
  name: string;
  mapping: Mapping;
  fixed: FixedValues;
  held: Record<string, unknown>;
  sign: AmountSign;
  filters: ColumnFilter[];
  calculated?: ColumnCalculations;
  amount_includes_commission?: boolean;
  commission_paid_by?: CommissionPayer;
};

export const FROM_ROWS = 'From the rows';

export const BLANK_LABEL = '(blank)';

export function columnFilters(filters: FormatFilter[], header: string[]): ColumnFilter[] {
  return filters.flatMap((filter) => {
    const column = columnIndex(header, filter.column);
    return column === -1 ? [] : [{ ...filter, column }];
  });
}

export function formatFilters(filters: ColumnFilter[], header: string[]): FormatFilter[] {
  return filters.map((filter) => ({ ...filter, column: header[filter.column] ?? '' }));
}

function columnCalculations(calculated: Calculations | undefined, header: string[]): ColumnCalculations {
  return Object.fromEntries(
    Object.entries(calculated ?? {}).flatMap(([key, each]) => {
      if (!each) return [];
      const terms = (operation: Operation, names: string[] = []) =>
        names.flatMap((name) => {
          const column = columnIndex(header, name);
          return column === -1 ? [] : [{ operation, column }];
        });
      const calculation = [...terms('multiply', each.multiply), ...terms('divide', each.divide)];
      return [[key, calculation.length > 1 ? calculation : calculationStartingWith(calculation[0]?.column)]];
    }),
  );
}

function namedCalculations(calculated: ColumnCalculations, header: string[]): Calculations {
  return Object.fromEntries(
    Object.entries(calculated)
      .filter(([, calculation]) => isCalculated(calculation))
      .map(([key, calculation]) => [key, namedCalculation(calculation, header)]),
  );
}

function startingPayer(fixed: FixedValues, fields: WizardField[], context: Record<string, unknown>): CommissionPayer {
  const field = fields.find((each) => each.account);
  const account = field ? (fixed[field.key] ?? '').trim() : '';
  return account !== '' && field?.control?.otherSide?.(account, context) ? 'other-side' : 'this-account';
}

export function payerOf(
  setup: StepSetup,
  fields: WizardField[],
  context: Record<string, unknown> = {},
): CommissionPayer {
  return setup.commission_paid_by ?? startingPayer(setup.fixed, fields, context);
}

export function setupOf(
  step: FormatStep,
  header: string[],
  fields: WizardField[] = [],
  context: Record<string, unknown> = {},
): StepSetup {
  const mapping: Mapping = {};
  for (const [name, key] of Object.entries(step.columns)) {
    const index = columnIndex(header, name);
    if (index !== -1) mapping[index] = key;
  }
  const payer = step.commission_paid_by ?? 'this-account';
  const payerChosenByHand =
    step.amount_includes_commission === true && payer !== startingPayer(step.fixed, fields, context);
  return {
    name: step.name,
    mapping,
    fixed: { ...step.fixed },
    held: { ...step.fixed },
    sign: step.sign,
    filters: columnFilters(step.filters, header),
    calculated: columnCalculations(step.calculated, header),
    amount_includes_commission: step.amount_includes_commission === true,
    ...(payerChosenByHand ? { commission_paid_by: payer } : {}),
  };
}

const signRulesRemovingMinus: AmountSign[] = ['absolute', 'negative', 'non-positive'];

export const commissionFits = (sign: AmountSign, payer: CommissionPayer) =>
  payer === 'other-side' || !signRulesRemovingMinus.includes(sign);

export const calculatedKeys = ({ calculated = {} }: Pick<StepSetup, 'calculated'>): string[] =>
  Object.keys(calculated).filter((key) => isCalculated(calculated[key]));

export function commissionOffered(setup: StepSetup, fields: WizardField[]): boolean {
  const amount = fields.find((field) => field.amount)?.key;
  const commission = fields.find((field) => field.commission)?.key;
  if (amount === undefined || commission === undefined) return false;
  const given = [...Object.values(setup.mapping), ...calculatedKeys(setup)];
  return given.includes(amount) && (given.includes(commission) || (setup.fixed[commission] ?? '').trim() !== '');
}

export function stepOf(
  setup: StepSetup,
  header: string[],
  fields: WizardField[] = [],
  context: Record<string, unknown> = {},
): { step: FormatStep } {
  const columns = Object.fromEntries(Object.entries(setup.mapping).map(([index, key]) => [header[Number(index)], key]));
  const fixed = Object.fromEntries(Object.entries(setup.fixed).filter(([, value]) => value.trim() !== ''));
  const calculated = namedCalculations(setup.calculated ?? {}, header);
  const payer = payerOf(setup, fields, context);
  const includesCommission =
    setup.amount_includes_commission === true && commissionOffered(setup, fields) && commissionFits(setup.sign, payer);
  return {
    step: {
      name: setup.name.trim(),
      filters: formatFilters(setup.filters, header),
      columns,
      fixed,
      sign: setup.sign,
      ...(Object.keys(calculated).length > 0 ? { calculated } : {}),
      ...(includesCommission ? { amount_includes_commission: true } : {}),
      ...(includesCommission && payer === 'other-side' ? { commission_paid_by: payer } : {}),
    },
  };
}

export function nameIssue(name: string, others: string[]): string | undefined {
  const trimmed = name.trim().toLowerCase();
  if (trimmed === '') return 'Name is required';
  if (others.some((other) => other.trim().toLowerCase() === trimmed)) return 'A step with this name already exists';
}

export function mappingOf({ rows, columns }: StepRows): Mapping {
  const header = rows[0] ?? [];
  return Object.fromEntries(Object.entries(columns).map(([name, key]) => [header.indexOf(name), key]));
}

export const PREVIEW_ROW_COUNT = 5;

export const PREVIEW_HEADING = `Preview (first ${PREVIEW_ROW_COUNT} rows)`;

export const previewTitle = (name: string) => `${name} ${PREVIEW_HEADING}`;

export const newStep = (): FormatStep => ({ name: 'Transactions', filters: [], columns: {}, fixed: {}, sign: 'as-is' });

export function newSetup(header: string[], fields: WizardField[], mode?: ImportMode): StepSetup {
  const columned = fields.filter((field) => !field.institution && !field.handOnly);
  return {
    ...setupOf(newStep(), header),
    mapping: mode ? autoMapMode(header, columned, mode) : autoMap(header, columned),
  };
}

export function missingGroupsOf(step: FormatStep, groups: FieldGroup[]): string[] {
  const given = new Set([
    ...Object.values(step.columns),
    ...Object.entries(step.fixed)
      .filter(([, value]) => value.trim() !== '')
      .map(([key]) => key),
  ]);
  return groups.filter((group) => !group.fields.some((key) => given.has(key))).map((group) => group.name);
}

export function groupIssues(steps: FormatStep[], groups: FieldGroup[]): string[] {
  return steps.flatMap((step) => missingGroupsOf(step, groups).map((name) => `Step "${step.name}" maps no ${name}`));
}

export type StepAccount = { from: 'step' | 'file'; name: string } | { from: 'rows' };

export function stepAccount(
  step: FormatStep,
  account: { key?: string; columns: string[]; file?: string; short: (text: string) => string },
): StepAccount | undefined {
  const own = account.key === undefined ? '' : (step.fixed[account.key] ?? '').trim();
  if (own !== '') return { from: 'step', name: account.short(own) };
  if (Object.values(step.columns).some((key) => account.columns.includes(key))) return { from: 'rows' };
  if (account.file !== undefined) return { from: 'file', name: account.short(account.file) };
  return undefined;
}

export type StepDetails = {
  set: { field: string; value: string }[];
  columns: { column: string; field: string }[];
  sign: string;
  includesCommission: boolean;
  commissionPaidBy: CommissionPayer;
  filters: { column: string; condition: string; values: string[] }[];
};

const conditionLabels: Record<FormatFilter['condition'], string> = {
  'one-of': 'is one of',
  'not-one-of': 'is not one of',
  contains: 'contains',
  'not-contains': 'does not contain',
};

export function stepDetails(
  step: FormatStep,
  labels: Record<string, string>,
  signs: Record<AmountSign, string>,
  short: (key: string, value: string) => string = (_, value) => value,
): StepDetails {
  return {
    set: Object.entries(step.fixed)
      .filter(([, value]) => value.trim() !== '')
      .map(([key, value]) => ({ field: labels[key] ?? key, value: short(key, value) })),
    columns: [
      ...Object.entries(step.columns).map(([column, key]) => ({ column, field: labels[key] ?? key })),
      ...Object.entries(step.calculated ?? {}).flatMap(([key, each]) =>
        each ? [{ column: formulaText(each), field: labels[key] ?? key }] : [],
      ),
    ],
    sign: signs[step.sign],
    includesCommission: step.amount_includes_commission === true,
    commissionPaidBy: step.commission_paid_by ?? 'this-account',
    filters: step.filters.map((each) => ({
      column: each.column,
      condition: conditionLabels[each.condition],
      values: 'values' in each ? each.values.map((value) => value || BLANK_LABEL) : [each.text],
    })),
  };
}

export const signLabels: Record<AmountSign, string> = {
  'as-is': 'As is',
  absolute: 'Absolute',
  invert: 'Invert',
  negative: 'Only negative',
  positive: 'Only positive',
  'non-negative': 'Non-negative',
  'non-positive': 'Non-positive',
};

export function modeOf(
  institutions: { id: number; mode?: string }[],
  modes: ImportMode[] | undefined,
  institutionId: string,
): ImportMode | undefined {
  const key = institutions.find((each) => String(each.id) === institutionId)?.mode;
  return modes?.find((mode) => mode.key === key);
}
