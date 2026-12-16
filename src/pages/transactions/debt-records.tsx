// The dialogs of a debt record made of a transaction (user-interface.md 5.2, New record): Debt opens a new debt of the
// transaction, Debt Repayment repays an open debt, and Edit changes the amount of a record.

import type { DebtRow } from '@services';
import { AmountInput, DateField, SearchSelect, TextInput } from '../../components/base';
import type { FormFields } from '../../components/data';
import { directionViews } from '../shared/debt-views';
import { DirectionLabel } from '../shared/debts';
import type { DebtDirection } from '../shared/debt-views';
import { numberInput } from '../shared/operations';
import type { LinkConfig } from './LinkedRecordDialog';
import type { DebtRecordKind } from './links';

/** The choices of the field Direction: each with its icon in its status color. */
const directionChoices = (['lent', 'borrowed'] as const).map((direction) => ({
  value: direction,
  label: directionViews[direction].label,
  content: <DirectionLabel direction={direction} />,
}));

/** The values of the dialog of a debt record, as the form holds them. */
type Values = Record<string, unknown>;

/** The lists the fields choose from: the open debts with an opening. */
type Choices = { debts: DebtRow[] };

const text = (value: unknown) => (typeof value === 'string' ? value : '');

const amountField: FormFields<Values, Choices>[number] = {
  id: 'original_amount',
  label: 'Original Amount',
  defaultValue: '',
  render: (control) => (
    <AmountInput label="Original Amount" required placeholder="0.00" {...control} value={text(control.value)} />
  ),
};

/**
 * The config of the dialog of a debt record.
 * @param kind - a new debt, a repayment of an open one, or Edit of a record of either.
 * @param save - writes the values: makes the record of the transaction, or changes the record of the id.
 * @param opens - the direction of a debt the transaction would open: it repays a debt of the other one.
 */
export function debtRecordConfig(
  kind: DebtRecordKind | 'edit',
  save: (values: Values, id?: number) => Promise<Awaited<ReturnType<NonNullable<LinkConfig['create']>>>>,
  opens?: DebtDirection,
): LinkConfig {
  const fields: FormFields<Values, Choices> =
    kind === 'opening'
      ? [
          {
            id: 'name',
            label: 'Name',
            defaultValue: '',
            render: (control) => (
              <TextInput label="Name" placeholder="Enter name" {...control} value={text(control.value)} />
            ),
          },
          {
            id: 'direction',
            label: 'Direction',
            defaultValue: opens ?? 'lent',
            render: ({ value, onChange, error }) => (
              <SearchSelect
                label="Direction"
                required
                value={text(value) || undefined}
                onChange={onChange}
                error={error}
                options={directionChoices}
                placeholder="Select direction..."
              />
            ),
          },
          { ...amountField, row: 'amount' },
          {
            id: 'to_repay',
            row: 'amount',
            label: 'To Repay',
            defaultValue: '',
            render: (control) => (
              <AmountInput label="To Repay" placeholder="0.00" {...control} value={text(control.value)} />
            ),
          },
          {
            id: 'deadline',
            label: 'Deadline',
            defaultValue: '',
            render: (control) => <DateField label="Deadline" {...control} value={text(control.value)} />,
          },
        ]
      : kind === 'repayment'
        ? [
            {
              id: 'debt_id',
              label: 'Debt',
              defaultValue: '',
              // A debt is repaid by money of the other sign than the one that opened it.
              render: ({ value, onChange, error }, { choices }) => (
                <SearchSelect
                  label="Debt"
                  required
                  value={
                    typeof value === 'number' || (typeof value === 'string' && value !== '') ? String(value) : undefined
                  }
                  onChange={onChange}
                  error={error}
                  options={(choices.debts ?? [])
                    .filter((debt) => debt.direction !== opens && debt.opening_transaction_id !== null)
                    .map((debt) => ({ value: String(debt.id), label: debt.name }))}
                  placeholder="Select debt..."
                  searchPlaceholder="Search debt..."
                />
              ),
            },
            amountField,
          ]
        : [amountField];
  return {
    title: kind === 'repayment' ? 'Debt Repayment' : 'Debt',
    list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 0 }),
    recordName: kind === 'repayment' ? 'debt repayment' : 'debt',
    rowName: () => '',
    fields: fields as unknown as LinkConfig['fields'],
    ...(kind === 'repayment' && {
      choices: {
        debts: () =>
          window.api.debts
            .list({ status: ['open', 'overdue'], no_opening: false, size: Number.MAX_SAFE_INTEGER })
            .then((page) => page.items),
      },
    }),
    lockedOnAdd: { fields: [], notice: 'Account, Date, and Currency follow the transaction.' },
    create: (values: Values) => save(sent(kind, values)),
    update: (id: number, values: Values) => save(sent(kind, values), id),
  } as unknown as LinkConfig;
}

/** What the backend takes of the values of the dialog. */
function sent(kind: DebtRecordKind | 'edit', values: Values): Values {
  const amount = numberInput(text(values.original_amount));
  if (kind === 'edit') return { original_amount: amount };
  if (kind === 'repayment') return { kind, debt_id: Number(values.debt_id), original_amount: amount };
  return {
    kind,
    name: text(values.name).trim(),
    direction: values.direction,
    original_amount: amount,
    to_repay: numberInput(text(values.to_repay)),
    deadline: text(values.deadline) || null,
  };
}
