import { useState } from 'react';
import { CircleAlert, LockKeyhole, RotateCcw } from 'lucide-react';
import type { DebtRecordLine, DebtRow, Result } from '@services';
import {
  AlertDialog,
  AmountInput,
  Button,
  Checkbox,
  DateField,
  SearchSelect,
  TextButton,
  TextInput,
  ToggleGroup,
} from '../components/base';
import { FilterGroup, usePanelLoad } from '../components/data';
import type { Column } from '../components/data';
import { formatAmount, formatDate, formatDifference, formatPercent } from '../format/formatters';
import { DataPage } from './data/DataPage';
import type { DataPageConfig, ListPage } from './data/useDataPage';
import { usePageLinks } from './data/relations';
import { currencyChoices } from './shared/currency-choices';
import { DebtAmount, DebtProgress, DebtStatusBadge, DirectionLabel } from './shared/debts';
import {
  debtStatusOptions,
  debtStatusViews,
  differenceName,
  directionOptions,
  directionViews,
  NO_OPENING,
} from './shared/debt-views';
import type { DebtDirection, DebtStatus } from './shared/debt-views';
import { numberInput } from './shared/operations';

/** The filters of the page. */
type DebtFilter = { direction: DebtDirection[]; status: DebtStatus[]; no_opening: boolean };

/** What the list is asked for besides the sort and the page. */
type DebtQuery = { direction: DebtDirection[]; status: DebtStatus[]; no_opening?: true };

/** The values of the Add / Edit form: the amounts as typed. */
type DebtValues = {
  name: string;
  direction: DebtDirection;
  currency: string;
  amount: string;
  to_repay: string;
  start: string;
  deadline: string;
};

/** The lists the fields choose from. */
type DebtChoices = { currencies: { code: string; name: string }[] };

/** The choices of the field Direction: each with its icon in its status color. */
const directionChoices = (['lent', 'borrowed'] as const).map((direction) => ({
  value: direction,
  label: directionViews[direction].label,
  content: <DirectionLabel direction={direction} />,
}));

/** An amount in the currency of a debt. */
const amountOf = (value: number, currency: string) => `${formatAmount(value)} ${currency}`;

/** An amount of a transaction with its sign: `+300.00 EUR`, `-500.00 EUR`. */
const signedOf = (value: number, currency: string) => `${formatDifference(value)} ${currency}`;

/** The columns of the table (user-interface.md 5.24, Debts). */
const columns: Column<DebtRow>[] = [
  {
    id: 'name',
    header: 'Name',
    kind: 'text',
    sortable: true,
  },
  {
    id: 'direction',
    header: 'Direction',
    kind: 'text',
    sortable: true,
    value: (row) => directionViews[row.direction].label,
    render: (row) => <DirectionLabel direction={row.direction} />,
  },
  { id: 'currency', header: 'Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
  {
    id: 'amount',
    header: 'Amount',
    kind: 'amount',
    sortable: true,
    // The amount of a debt added by hand has the warning: no transaction tells it.
    render: (row) => <DebtAmount amount={row.amount} opened={row.opening_transaction_id !== null} />,
    detail: (row) => <DebtAmount amount={row.amount} opened={row.opening_transaction_id !== null} />,
  },
  { id: 'to_repay', header: 'To Repay', kind: 'amount', sortable: true },
  { id: 'repaid', header: 'Repaid', kind: 'amount', sortable: true },
  {
    id: 'progress',
    header: 'Progress',
    kind: 'text',
    sortable: true,
    value: (row) => row.progress,
    render: (row) => <DebtProgress progress={row.progress} />,
    // The bar is for the table; the details say the percent.
    detail: (row) => formatPercent(row.progress),
  },
  { id: 'start', header: 'Start', kind: 'date', sortable: true },
  { id: 'deadline', header: 'Deadline', kind: 'date', sortable: true },
  {
    id: 'status',
    header: 'Status',
    kind: 'status',
    sortable: true,
    value: (row) => debtStatusViews[row.status].label,
    render: (row) => <DebtStatusBadge status={row.status} />,
  },
  {
    id: 'closed_on',
    header: 'Closed On',
    kind: 'date',
    sortable: true,
    // What a closed debt cost, earned, or forgave.
    detailAfter: [
      {
        label: (row) => differenceName(row),
        value: (row) => (row.difference === null ? null : amountOf(Math.abs(row.difference), row.currency)),
      },
    ],
  },
];

/** The values a debt with an opening takes from its transaction: Edit shows them disabled. */
const FOLLOWS_OPENING = ['amount', 'currency', 'start'] as const;

/** What `create` and `update` take: the amounts as numbers, To repay the Amount and Deadline none when left empty. */
const sent = (values: DebtValues) => ({
  name: values.name,
  direction: values.direction,
  currency: values.currency,
  amount: numberInput(values.amount),
  to_repay: numberInput(values.to_repay.trim() === '' ? values.amount : values.to_repay),
  start: values.start,
  deadline: values.deadline || null,
});

const config: DataPageConfig<DebtRow, DebtFilter, DebtValues, ListPage<DebtRow>, DebtQuery, DebtChoices> = {
  title: 'Debts',
  // Looked up on each call: `window.api` is set by the preload, after this module loads in tests.
  list: (request) => window.api.debts.list(request as never),
  query: ({ direction, status, no_opening }) => ({ direction, status, ...(no_opening && { no_opening: true }) }),
  columns,
  defaultSort: { column: 'name', order: 'asc' },
  choices: { currencies: currencyChoices },
  filters: {
    defaults: { direction: [], status: [], no_opening: false },
    render: (value, onChange) => (
      <>
        <FilterGroup title="Direction" changed={value.direction.length > 0}>
          <ToggleGroup
            type="multiple"
            value={value.direction}
            onChange={(direction) => onChange({ ...value, direction })}
            options={directionOptions}
          />
        </FilterGroup>
        <FilterGroup title="Status" changed={value.status.length > 0}>
          <ToggleGroup
            type="multiple"
            value={value.status}
            onChange={(status) => onChange({ ...value, status })}
            options={debtStatusOptions}
          />
        </FilterGroup>
        <FilterGroup title="Opening" changed={value.no_opening}>
          <Checkbox
            label={NO_OPENING}
            checked={value.no_opening}
            onChange={(checked) => onChange({ ...value, no_opening: checked === true })}
          />
        </FilterGroup>
      </>
    ),
  },
  details: {
    badge: (row) => <DebtStatusBadge status={row.status} variant="soft" />,
    order: [
      'name',
      'direction',
      'currency',
      'amount',
      'to_repay',
      'repaid',
      'progress',
      'start',
      'deadline',
      'closed_on',
    ],
    action: {
      label: (row) => (row.status === 'closed' ? 'Reopen Debt' : 'Close Debt'),
      icon: (row) => (row.status === 'closed' ? RotateCcw : LockKeyhole),
      dialog: (row, onClose) => <CloseDialog row={row} onClose={onClose} />,
    },
    extra: (row, { answer }) => <DebtRecords row={row} version={answer} />,
  },
  recordName: 'debt',
  rowName: (row) => row.name,
  fields: [
    {
      id: 'name',
      label: 'Name',
      defaultValue: '',
      render: (control) => <TextInput label="Name" required placeholder="Enter name" {...control} />,
    },
    {
      id: 'direction',
      row: 'kind',
      label: 'Direction',
      defaultValue: 'lent',
      render: ({ value, onChange, error, disabled }) => (
        <SearchSelect
          label="Direction"
          required
          value={value || undefined}
          onChange={(direction) => onChange(direction as DebtDirection)}
          error={error}
          disabled={disabled}
          options={directionChoices}
          placeholder="Select direction..."
        />
      ),
    },
    {
      id: 'currency',
      row: 'kind',
      label: 'Currency',
      defaultValue: 'EUR',
      render: ({ value, onChange, error, disabled }, { choices }) => (
        <SearchSelect
          label="Currency"
          required
          value={value || undefined}
          onChange={onChange}
          error={error}
          disabled={disabled}
          options={(choices.currencies ?? []).map(({ code, name }) => ({
            value: code,
            label: code,
            description: name,
          }))}
          placeholder="Select currency..."
          searchPlaceholder="Search currency..."
        />
      ),
    },
    {
      id: 'amount',
      row: 'amount',
      label: 'Amount',
      defaultValue: '',
      render: (control) => <AmountInput label="Amount" required placeholder="0.00" {...control} />,
    },
    {
      id: 'to_repay',
      row: 'amount',
      label: 'To Repay',
      defaultValue: '',
      // Left empty, it is saved as the Amount.
      render: (control) => <AmountInput label="To Repay" placeholder="0.00" {...control} />,
    },
    {
      id: 'start',
      row: 'dates',
      // The two dates stand one after the other at their own width.
      track: 'max-content',
      label: 'Start',
      defaultValue: '',
      render: (control) => <DateField label="Start" required {...control} />,
    },
    {
      id: 'deadline',
      row: 'dates',
      track: 'max-content',
      label: 'Deadline',
      defaultValue: '',
      render: (control) => <DateField label="Deadline" {...control} />,
    },
  ],
  valuesOf: (row) => ({
    name: row.name,
    direction: row.direction,
    currency: row.currency,
    amount: String(row.amount),
    to_repay: String(row.to_repay),
    start: row.start,
    deadline: row.deadline ?? '',
  }),
  locked: (row) => (row.opening_transaction_id === null ? [] : FOLLOWS_OPENING),
  lockedNotice: 'Amount, Currency, and Start follow the opening transaction.',
  create: (values) => window.api.debts.create(sent(values)),
  update: (id, values) => window.api.debts.update(id, sent(values)),
  batchDelete: (selection) => window.api.debts.batchDelete(selection as never),
  fileName: 'debts',
  export: (selection, columns) => window.api.debts.export(selection as never, columns),
};

/** Close Debt or Reopen Debt of the details panel: asks first, then writes. */
function CloseDialog({ row, onClose }: { row: DebtRow; onClose: (saved: boolean) => void }) {
  const reopen = row.status === 'closed';
  const title = reopen ? 'Reopen Debt' : 'Close Debt';
  const [failed, setFailed] = useState<string>();
  const write = async () => {
    const result: Result<DebtRow> = await (reopen ? window.api.debts.reopen(row.id) : window.api.debts.close(row.id));
    if (result.ok) onClose(true);
    else setFailed(result.issues.map((issue) => issue.message).join('\n'));
  };
  const rest = Math.max(0, row.to_repay - row.repaid);
  return (
    <AlertDialog
      tone={failed ? 'danger' : 'neutral'}
      icon={failed ? CircleAlert : reopen ? RotateCcw : LockKeyhole}
      title={title}
      onClose={() => onClose(false)}
      actions={
        <>
          <Button variant="secondary" onClick={() => onClose(false)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void write()}>
            {title}
          </Button>
        </>
      }
    >
      <p className="whitespace-pre-line">
        {failed ??
          (reopen
            ? 'The debt is open again. To Repay stays as the Close fixed it, and can be changed.'
            : `What is left, ${amountOf(rest, row.currency)}, is forgiven: To Repay becomes ${amountOf(row.repaid, row.currency)}.`)}
      </p>
    </AlertDialog>
  );
}

/** The sections Opening and Repayments of Debt Details, each line opening its transaction. */
function DebtRecords({ row, version }: { row: DebtRow; version: unknown }) {
  const links = usePageLinks();
  // The debt the records were loaded for: until those of the next one load, the sections show the debt before as it was.
  const { data: loaded } = usePanelLoad(
    row.id,
    async () => ({ debt: row, lines: await window.api.debts.records(row.id) }),
    [version],
  );
  if (!loaded) return null;
  const { debt, lines } = loaded;
  const opening = lines.filter((line) => line.kind === 'opening');
  const repayments = lines.filter((line) => line.kind === 'repayment');
  const open = (line: DebtRecordLine) =>
    links.open({ page: 'data/transactions', filters: {}, details: line.transaction_id });
  return (
    <>
      <RecordLines
        title="Opening"
        empty={NO_OPENING}
        lines={opening}
        sign={debt.direction === 'lent' ? -1 : 1}
        currency={debt.currency}
        onOpen={open}
      />
      <RecordLines
        title="Repayments"
        empty="No repayments"
        lines={repayments}
        sign={debt.direction === 'lent' ? 1 : -1}
        currency={debt.currency}
        onOpen={open}
      />
    </>
  );
}

/**
 * A section of the records of a debt: the date and the description of each, its amount with the sign of its
 * transaction, and in another currency what it counts.
 */
function RecordLines({
  title,
  empty,
  lines,
  sign,
  currency,
  onOpen,
}: {
  title: string;
  empty: string;
  lines: DebtRecordLine[];
  /** The sign of the transactions of the section: money out of a lent debt opens it, money in repays it. */
  sign: 1 | -1;
  currency: string;
  onOpen: (line: DebtRecordLine) => void;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2 border-t border-border p-5">
      <h3 className="font-overline text-text-muted uppercase">{title}</h3>
      {lines.length === 0 ? (
        <p className="font-body text-text-muted">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.id} className="flex items-baseline justify-between gap-4">
              <TextButton className="min-w-0 truncate text-left" onClick={() => onOpen(line)}>
                {[formatDate(line.date), line.description].filter(Boolean).join(' · ')}
              </TextButton>
              <span className="font-numeric shrink-0 text-right text-text">
                {signedOf(sign * line.original_amount, line.original_currency)}
                {line.original_currency !== currency && (
                  <span className="block text-text-muted">
                    {line.amount === null ? 'No rate' : signedOf(sign * line.amount, currency)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Accounts → Debts (user-interface.md 5.24). */
export function DebtsPage() {
  return <DataPage config={config} />;
}
