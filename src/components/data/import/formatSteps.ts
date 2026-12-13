import { autoMap, autoMapMode, columnIndex } from '../../../csv';
import type { WizardField } from './MapStep';
import type {
  AmountSign,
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

/** A step of a format as Map and Filter hold it: columns by their place in the file. */
export type StepSetup = {
  name: string;
  mapping: Mapping;
  /** The values set by hand, by field. */
  fixed: FixedValues;
  /** What the controls of the fields with a value set by hand hold, by field. */
  held: Record<string, unknown>;
  sign: AmountSign;
  filters: ColumnFilter[];
  /** The amount of a row includes its commission; written to the step only while `commissionOffered` gives true and the sign keeps the minus. */
  amount_includes_commission?: boolean;
  /** Who paid that commission, as chosen by hand; without it the account of the step decides (`payerOf`). */
  commission_paid_by?: CommissionPayer;
};

/**
 * Filters of a format as Filter holds them; a filter on a column the file lacks is left out.
 * @param header - the header row of the file.
 */
export function columnFilters(filters: FormatFilter[], header: string[]): ColumnFilter[] {
  return filters.flatMap((filter) => {
    const column = columnIndex(header, filter.column);
    return column === -1 ? [] : [{ ...filter, column }];
  });
}

/** Filters as a format holds them, named by the headers of the file. */
export function formatFilters(filters: ColumnFilter[], header: string[]): FormatFilter[] {
  return filters.map((filter) => ({ ...filter, column: header[filter.column] ?? '' }));
}

/**
 * Who paid the commission of a step until it is chosen by hand: the other side when the step sets an account of
 * another institution, else this account.
 * @param fixed - the values of the step set by hand.
 * @param fields - the fields of the statement: the account among them.
 * @param context - what the control of the account reads: the institution of the format.
 */
function startingPayer(fixed: FixedValues, fields: WizardField[], context: Record<string, unknown>): CommissionPayer {
  const field = fields.find((each) => each.account);
  const account = field ? (fixed[field.key] ?? '').trim() : '';
  return account !== '' && field?.control?.otherSide?.(account, context) ? 'other-side' : 'this-account';
}

/** Who paid the commission of a step: the choice made by hand, else the one its account starts with. */
export function payerOf(
  setup: StepSetup,
  fields: WizardField[],
  context: Record<string, unknown> = {},
): CommissionPayer {
  return setup.commission_paid_by ?? startingPayer(setup.fixed, fields, context);
}

/**
 * A step of a format as Map and Filter hold it. Who paid the commission counts as chosen by hand when it is not what
 * the account of the step starts with.
 * @param header - the header row of the file.
 * @param fields - the fields of the statement.
 * @param context - what the control of the account reads: the institution of the format.
 */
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
  const chosen = step.amount_includes_commission === true && payer !== startingPayer(step.fixed, fields, context);
  return {
    name: step.name,
    mapping,
    fixed: { ...step.fixed },
    held: { ...step.fixed },
    sign: step.sign,
    filters: columnFilters(step.filters, header),
    amount_includes_commission: step.amount_includes_commission === true,
    ...(chosen ? { commission_paid_by: payer } : {}),
  };
}

/** The rules of the sign that remove the minus of money out. */
const unsignedRules: AmountSign[] = ['absolute', 'negative', 'non-positive'];

/** Whether the commission can be taken out of the amounts of a sign: one this account paid needs the minus kept. */
export const commissionFits = (sign: AmountSign, payer: CommissionPayer) =>
  payer === 'other-side' || !unsignedRules.includes(sign);

/**
 * Whether Filter of a step offers that its amount includes the commission: while the step maps the amount to a column
 * and gives the commission by a column or a value set by hand.
 * @param fields - the fields of the statement: the amount and the commission among them.
 */
export function commissionOffered(setup: StepSetup, fields: WizardField[]): boolean {
  const amount = fields.find((field) => field.amount)?.key;
  const commission = fields.find((field) => field.commission)?.key;
  if (amount === undefined || commission === undefined) return false;
  const mapped = Object.values(setup.mapping);
  return mapped.includes(amount) && (mapped.includes(commission) || (setup.fixed[commission] ?? '').trim() !== '');
}

/**
 * A step of a format from what Map and Filter hold; the amount includes the commission only while Filter offers it.
 * @param header - the header row of the file.
 * @param fields - the fields of the statement.
 * @param context - what the control of the account reads: the institution of the format.
 */
export function stepOf(
  setup: StepSetup,
  header: string[],
  fields: WizardField[] = [],
  context: Record<string, unknown> = {},
): { step: FormatStep } {
  const columns = Object.fromEntries(Object.entries(setup.mapping).map(([index, key]) => [header[Number(index)], key]));
  const fixed = Object.fromEntries(Object.entries(setup.fixed).filter(([, value]) => value.trim() !== ''));
  const payer = payerOf(setup, fields, context);
  const included =
    setup.amount_includes_commission === true && commissionOffered(setup, fields) && commissionFits(setup.sign, payer);
  return {
    step: {
      name: setup.name.trim(),
      filters: formatFilters(setup.filters, header),
      columns,
      fixed,
      sign: setup.sign,
      ...(included ? { amount_includes_commission: true } : {}),
      ...(included && payer === 'other-side' ? { commission_paid_by: payer } : {}),
    },
  };
}

/**
 * What keeps a step from taking this name: none, or a name another step has, ignoring case.
 * @param others - the names of the other steps of the format.
 */
export function nameIssue(name: string, others: string[]): string | undefined {
  const trimmed = name.trim().toLowerCase();
  if (trimmed === '') return 'Name is required';
  if (others.some((other) => other.trim().toLowerCase() === trimmed)) return 'A step with this name already exists';
}

/** The columns of the rows of a step by their place, as Confirm reads them. */
export function mappingOf({ rows, columns }: StepRows): Mapping {
  const header = rows[0] ?? [];
  return Object.fromEntries(Object.entries(columns).map(([name, key]) => [header.indexOf(name), key]));
}

/** The heading of the preview of a step on Confirm: "Operations Preview (first 5 rows)". */
export const previewTitle = (name: string) => `${name} Preview (first 5 rows)`;

/** A new step: nothing mapped, no filter, and the name `Transactions`, which a file of one step keeps. */
export const newStep = (): FormatStep => ({ name: 'Transactions', filters: [], columns: {}, fixed: {}, sign: 'as-is' });

/**
 * What Map and Filter of a new step start with: the columns whose header is the key, the name, or an alias of a
 * field Map shows mapped to it, as the statement wizard maps a file; with a mode, of the fields of the mode.
 * @param header - the header row of the file, or the columns of a format without one.
 * @param fields - the fields of the statement; the institution and the fields set by hand only take no column.
 * @param mode - the mode of the institution of the format; none without modes.
 */
export function newSetup(header: string[], fields: WizardField[], mode?: ImportMode): StepSetup {
  const columned = fields.filter((field) => !field.institution && !field.handOnly);
  return {
    ...setupOf(newStep(), header),
    mapping: mode ? autoMapMode(header, columned, mode) : autoMap(header, columned),
  };
}

/**
 * The groups of fields a step gives none of, by a column or a value set by hand, such as the fields that name the
 * account of a row.
 * @returns the names of those groups, in the given order.
 */
export function missingGroupsOf(step: FormatStep, groups: FieldGroup[]): string[] {
  const given = new Set([
    ...Object.values(step.columns),
    ...Object.entries(step.fixed)
      .filter(([, value]) => value.trim() !== '')
      .map(([key]) => key),
  ]);
  return groups.filter((group) => !group.fields.some((key) => given.has(key))).map((group) => group.name);
}

/** What the steps that give no field of a group say: `Step "Fees" maps no account`, a line per step and group. */
export function groupIssues(steps: FormatStep[], groups: FieldGroup[]): string[] {
  return steps.flatMap((step) => missingGroupsOf(step, groups).map((name) => `Step "${step.name}" maps no ${name}`));
}

/** The account the rows of a step get: set by the step, read from a column of the rows, or the account of the file. */
export type StepAccount = { from: 'step' | 'file'; name: string } | { from: 'rows' };

/**
 * The account the rows of a step get, by the rule of a statement: the step's own, else a column of the rows, else the
 * account of the file.
 * @param step - the step.
 * @param account - the key of the account field, the fields that read an account from a column, the account of the
 * file as its field holds it, and the short name of an account.
 * @returns none when the rows get no account.
 */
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

/** What a step holds, as the details of its row in the steps list show it. */
export type StepDetails = {
  /** The values set by hand: the label of the field and the value. */
  set: { field: string; value: string }[];
  /** The columns: the header of the file and the label of the field it goes into. */
  columns: { column: string; field: string }[];
  /** The name of the rule of the sign. */
  sign: string;
  /** The amount includes the commission, which the import takes out. */
  includesCommission: boolean;
  /** Who paid that commission. */
  commissionPaidBy: CommissionPayer;
  /** The filters: the column, the name of the condition, and its values (the text of a text condition). */
  filters: { column: string; condition: string; values: string[] }[];
};

/** The names of the conditions of a filter, as Filter shows them. */
const conditionLabels: Record<FormatFilter['condition'], string> = {
  'one-of': 'is one of',
  'not-one-of': 'is not one of',
  contains: 'contains',
  'not-contains': 'does not contain',
};

/**
 * What a step holds: its values set by hand, its columns, the rule of its sign, and its filters, named by the labels
 * of the fields; an empty value of a filter is `(blank)`.
 * @param labels - the label of each field, by key.
 * @param signs - the name of each rule of the sign.
 * @param short - the name a value set by hand shows, such as the short name of an account.
 */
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
    columns: Object.entries(step.columns).map(([column, key]) => ({ column, field: labels[key] ?? key })),
    sign: signs[step.sign],
    includesCommission: step.amount_includes_commission === true,
    commissionPaidBy: step.commission_paid_by ?? 'this-account',
    filters: step.filters.map((each) => ({
      column: each.column,
      condition: conditionLabels[each.condition],
      values: 'values' in each ? each.values.map((value) => value || '(blank)') : [each.text],
    })),
  };
}

/** The rules of the sign of the amount, by their names. */
export const signLabels: Record<AmountSign, string> = {
  'as-is': 'As is',
  absolute: 'Absolute',
  invert: 'Invert',
  negative: 'Only negative',
  positive: 'Only positive',
  'non-negative': 'Non-negative',
  'non-positive': 'Non-positive',
};

/**
 * The mode of an institution, which Map of a step shows.
 * @param institutions - the institutions, each with the key of its mode.
 * @param modes - the modes of Map; none without modes.
 * @param institution - the id of the institution, as text; empty while none is chosen.
 */
export function modeOf(
  institutions: { id: number; mode?: string }[],
  modes: ImportMode[] | undefined,
  institution: string,
): ImportMode | undefined {
  const key = institutions.find((each) => String(each.id) === institution)?.mode;
  return modes?.find((mode) => mode.key === key);
}
