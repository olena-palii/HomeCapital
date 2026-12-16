import { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  CircleCheck,
  Clock,
  Coins,
  EyeOff,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Split,
  TrendingUp,
} from 'lucide-react';
import {
  ActionMenu,
  AmountInput,
  Button,
  Checkbox,
  DateField,
  Dialog,
  DialogBody,
  DialogFooter,
  FormRow,
  FormStack,
  MessageBox,
  Select,
  Tabs,
  TextArea,
  TextInput,
  Toast,
  ToggleGroup,
} from '../../components/base';
import type { ActionMenuItem, ToastTone } from '../../components/base';
import {
  ConfirmDeleteDialog,
  DataTable,
  DataToolbar,
  DetailsPanel,
  FilterGroup,
  LockedFieldsNotice,
  RecordTransactionSection,
  TransactionRecordsSection,
  TransactionStatusBadge,
  noSelection,
  selectedCount,
} from '../../components/data';
import type { Column, LinkTable, LinkedRecordItem, Selection, Sort, TransactionStatus } from '../../components/data';
import { formatAmount, formatDate } from '../../format/formatters';
import { Example, Section } from '../chrome';

type PrototypeTransaction = {
  id: number;
  date: string;
  institution: string;
  account: string;
  original_amount: number;
  original_currency: string;
  bank_description: string;
  bank_counterparty: string | null;
  bank_status: string;
  bank_original_amount: number | null;
  bank_original_currency: string | null;
  ignored: boolean;
  /** Monotonic order of when this transaction last became approved or ignored; higher appears first. */
  statusChangedAt: number;
  records: LinkedRecordItem[];
};

const recordMenuItems: ActionMenuItem[] = [
  { value: 'expenses', label: 'Expense', icon: ShoppingBag },
  { value: 'incomes', label: 'Income', icon: TrendingUp },
  { value: 'taxes', label: 'Tax', icon: Receipt },
  { value: 'commissions', label: 'Commission', icon: Percent },
  { value: 'dividends', label: 'Dividend', icon: Coins },
  { value: 'transfers', label: 'Transfer', icon: ArrowLeftRight },
];

const tableSingular: Record<LinkTable, string> = {
  expenses: 'Expense',
  incomes: 'Income',
  taxes: 'Tax',
  commissions: 'Commission',
  dividends: 'Dividend',
  transfers: 'Transfer',
  investments: 'Investment',
  crypto_investments: 'Crypto Investment',
  debt_records: 'Debt',
};

/** Round to two decimals for transaction status comparison. */
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Computes linked total, remainder, and derived status from a transaction's records and ignored flag. */
function transactionSummary(tx: PrototypeTransaction): {
  status: TransactionStatus;
  linked: number;
  remainder: number;
} {
  const linked = round2(tx.records.reduce((sum, r) => sum + r.adds, 0));
  const remainder = round2(tx.original_amount - linked);
  if (tx.ignored) return { status: 'ignored', linked, remainder };
  if (tx.records.length > 0 && Math.abs(remainder) < 0.005) return { status: 'approved', linked, remainder: 0 };
  return { status: 'pending', linked, remainder };
}

/** What a new record dialog starts with for the given transaction remainder and table. */
function defaultAmountFor(
  table: LinkTable,
  remainder: number,
): { amount: string; direction?: 'outgoing' | 'incoming' } {
  if (table === 'transfers') {
    return {
      amount: Math.abs(remainder).toFixed(2),
      direction: remainder < 0 ? 'outgoing' : 'incoming',
    };
  }
  // Expenses, taxes, and commissions add minus their amount; incomes and dividends add their amount.
  const signed = table === 'expenses' || table === 'taxes' || table === 'commissions' ? -remainder : remainder;
  return { amount: signed.toFixed(2) };
}

/** What a record adds to its transaction, signed. */
function addsFor(table: LinkTable, originalAmount: number, direction?: 'outgoing' | 'incoming'): number {
  if (table === 'transfers') return direction === 'outgoing' ? -originalAmount : originalAmount;
  if (table === 'expenses' || table === 'taxes' || table === 'commissions') return -originalAmount;
  return originalAmount;
}

/** Invented transactions matching the examples in the Transaction Links design. */
const initialTransactions: PrototypeTransaction[] = [
  {
    id: 1,
    date: '2026-03-02',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -105.0,
    original_currency: 'EUR',
    bank_description: 'AMAZON EU S.A.R.L. LUXEMBOURG',
    bank_counterparty: 'Amazon EU',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 0,
    records: [
      {
        table: 'expenses',
        id: 101,
        original_amount: 100.0,
        adds: -100.0,
        description: 'USB-C hub and cables',
        label: 'Electronics',
      },
    ],
  },
  {
    id: 2,
    date: '2026-03-05',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -45.0,
    original_currency: 'EUR',
    bank_description: 'ALBERT HYPERMARKET PRAGUE',
    bank_counterparty: 'Albert',
    bank_status: 'Completed',
    bank_original_amount: 1152.3,
    bank_original_currency: 'CZK',
    ignored: false,
    statusChangedAt: 0,
    records: [],
  },
  {
    id: 3,
    date: '2026-03-08',
    institution: 'Wise',
    account: 'Euro',
    original_amount: 800.0,
    original_currency: 'EUR',
    bank_description: 'ACME CORP MARCH SALARY NET',
    bank_counterparty: 'Acme Corp',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 0,
    records: [
      {
        table: 'incomes',
        id: 201,
        original_amount: 1000.0,
        adds: 1000.0,
        description: 'Gross monthly salary',
        label: 'Salary',
      },
    ],
  },
  {
    id: 4,
    date: '2026-03-10',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: 12.0,
    original_currency: 'EUR',
    bank_description: 'ZARA.COM REFUND #8841',
    bank_counterparty: 'Zara',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 0,
    records: [],
  },
  {
    id: 5,
    date: '2026-03-12',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -300.0,
    original_currency: 'EUR',
    bank_description: 'SEPA TRANSFER TO WISE EUR',
    bank_counterparty: 'Own account',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 0,
    records: [],
  },
  {
    id: 6,
    date: '2026-03-14',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: 0.0,
    original_currency: 'EUR',
    bank_description: 'CARD VERIFICATION CHECK',
    bank_counterparty: 'Apple',
    bank_status: 'Pending',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 0,
    records: [],
  },
  {
    id: 7,
    date: '2026-03-01',
    institution: 'Wise',
    account: 'Euro',
    original_amount: 980.0,
    original_currency: 'EUR',
    bank_description: 'CLIENT INVOICE #412 WIRE',
    bank_counterparty: 'Studio North GmbH',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 2,
    records: [
      {
        table: 'incomes',
        id: 202,
        original_amount: 980.0,
        adds: 980.0,
        description: 'Invoice #412 (20 EUR external commission not linked)',
        label: 'Freelance',
      },
    ],
  },
  {
    id: 8,
    date: '2026-02-28',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: -18.5,
    original_currency: 'EUR',
    bank_description: 'LIDL PRAGUE 04',
    bank_counterparty: 'Lidl',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: false,
    statusChangedAt: 1,
    records: [
      {
        table: 'expenses',
        id: 102,
        original_amount: 18.5,
        adds: -18.5,
        description: 'Groceries',
        label: 'Food',
      },
    ],
  },
  {
    id: 9,
    date: '2026-02-25',
    institution: 'Monobank',
    account: 'Black •• 1234',
    original_amount: 0.0,
    original_currency: 'EUR',
    bank_description: 'HOTEL PRE-AUTHORIZATION CHECK',
    bank_counterparty: 'Booking.com',
    bank_status: 'Completed',
    bank_original_amount: null,
    bank_original_currency: null,
    ignored: true,
    statusChangedAt: 1,
    records: [],
  },
];

type Flow = 'in' | 'out';
type ReconciliationFilters = { flow: Flow[]; currencies: string[]; bankStatus: string[] };
const emptyFilters: ReconciliationFilters = { flow: [], currencies: [], bankStatus: [] };

const flowOptions: { value: Flow; label: string }[] = [
  { value: 'in', label: 'Money In' },
  { value: 'out', label: 'Money Out' },
];

const currencyOptions = ['EUR', 'CZK', 'USD'].map((code) => ({ value: code, label: code }));
const bankStatusOptions = ['Completed', 'Pending'].map((status) => ({ value: status, label: status }));

const labelOptionsByTable: Record<LinkTable, { value: string; label: string }[]> = {
  expenses: [
    { value: 'Food', label: 'Food' },
    { value: 'Electronics', label: 'Electronics' },
    { value: 'Clothing', label: 'Clothing' },
  ],
  incomes: [
    { value: 'Salary', label: 'Salary' },
    { value: 'Freelance', label: 'Freelance' },
  ],
  taxes: [
    { value: 'Income Tax', label: 'Income Tax' },
    { value: 'Social', label: 'Social' },
  ],
  commissions: [
    { value: 'Banking', label: 'Banking' },
    { value: 'Card FX', label: 'Card FX' },
  ],
  dividends: [
    { value: 'VWCE', label: 'VWCE' },
    { value: 'AAPL', label: 'AAPL' },
  ],
  transfers: [
    { value: 'Wise Euro', label: 'Wise - Euro' },
    { value: 'Cash Wallet', label: 'Cash - Wallet' },
  ],
  investments: [
    { value: 'VWCE', label: 'VWCE' },
    { value: 'AAPL', label: 'AAPL' },
  ],
  crypto_investments: [
    { value: 'BTC', label: 'BTC' },
    { value: 'ETH', label: 'ETH' },
  ],
  debt_records: [
    { value: 'Anna 2026-03', label: 'Anna 2026-03' },
    { value: 'Loan iPhone', label: 'Loan iPhone' },
  ],
};

const labelFieldName: Record<LinkTable, string> = {
  expenses: 'Category',
  incomes: 'Category',
  taxes: 'Type',
  commissions: 'Type',
  dividends: 'Stock',
  transfers: 'Other Account',
  investments: 'Stock',
  crypto_investments: 'Asset',
  debt_records: 'Debt',
};

/** New record dialog opened from a transaction, with Date, Currency, and Account locked. */
function NewRecordFromTransactionDialog({
  transaction,
  table,
  remainder,
  onSave,
  onClose,
}: {
  transaction: PrototypeTransaction;
  table: LinkTable;
  remainder: number;
  onSave: (record: LinkedRecordItem) => void;
  onClose: () => void;
}) {
  const defaults = defaultAmountFor(table, remainder);
  const [amount, setAmount] = useState(defaults.amount);
  const [label, setLabel] = useState(labelOptionsByTable[table][0].value);
  const [description, setDescription] = useState(transaction.bank_description);
  const [mandatory, setMandatory] = useState(false);
  const [regular, setRegular] = useState(false);
  const [error, setError] = useState<string>();

  const accountText = `${transaction.institution} - ${transaction.account}`;

  const handleSave = () => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || amount.trim() === '') {
      setError('Enter a valid amount');
      return;
    }
    onSave({
      table,
      id: Math.floor(Math.random() * 9000) + 1000,
      direction: defaults.direction,
      original_amount: parsed,
      adds: addsFor(table, parsed, defaults.direction),
      description: description.trim() || null,
      label,
    });
  };

  return (
    <Dialog title={`Add ${tableSingular[table]}`} onClose={onClose}>
      <DialogBody>
        <FormStack>
          <LockedFieldsNotice message="Account, Date, and Currency follow the transaction." />
          <TextInput label="Account" value={accountText} onChange={() => {}} disabled />
          <DateField label="Date" required value={transaction.date} onChange={() => {}} disabled />
          <FormRow>
            <AmountInput
              label={
                table === 'transfers'
                  ? defaults.direction === 'outgoing'
                    ? 'Sent Amount'
                    : 'Received Amount'
                  : 'Amount'
              }
              required
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError(undefined);
              }}
              error={error}
            />
            <Select
              label="Currency"
              required
              value={transaction.original_currency}
              onChange={() => {}}
              disabled
              options={currencyOptions}
            />
          </FormRow>
          <Select
            label={labelFieldName[table]}
            required
            value={label}
            onChange={setLabel}
            options={labelOptionsByTable[table]}
          />
          {table === 'expenses' && (
            <FormRow>
              <Checkbox label="Mandatory" checked={mandatory} onChange={setMandatory} />
              <Checkbox label="Regular" checked={regular} onChange={setRegular} />
            </FormRow>
          )}
          <TextArea
            label="Description"
            value={description}
            onChange={setDescription}
            placeholder="Enter description..."
          />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={handleSave}>
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** Edit dialog of a linked record: Account, Date, Amount, and Currency are locked; category/type and description stay editable. */
function EditLinkedRecordDialog({
  transaction,
  record,
  onSave,
  onClose,
}: {
  transaction: PrototypeTransaction;
  record: LinkedRecordItem;
  onSave: (updated: LinkedRecordItem) => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(record.label);
  const [description, setDescription] = useState(record.description ?? '');
  const accountText = `${transaction.institution} - ${transaction.account}`;

  return (
    <Dialog title={`Edit ${tableSingular[record.table]}`} onClose={onClose}>
      <DialogBody>
        <FormStack>
          <LockedFieldsNotice message="Account, Date, and Currency follow the linked transaction." />
          <TextInput label="Account" value={accountText} onChange={() => {}} disabled />
          <DateField label="Date" required value={transaction.date} onChange={() => {}} disabled />
          <FormRow>
            <AmountInput
              label="Amount"
              required
              value={record.original_amount.toFixed(2)}
              onChange={() => {}}
              disabled
            />
            <Select
              label="Currency"
              required
              value={transaction.original_currency}
              onChange={() => {}}
              disabled
              options={currencyOptions}
            />
          </FormRow>
          <Select
            label={labelFieldName[record.table]}
            required
            value={label}
            onChange={setLabel}
            options={labelOptionsByTable[record.table]}
          />
          <TextArea label="Description" value={description} onChange={setDescription} />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          type="submit"
          onClick={() => onSave({ ...record, label, description: description.trim() || null })}
        >
          Save
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

/** The tables whose records a part is split off. */
const splitTables: LinkTable[] = ['expenses', 'incomes', 'taxes'];

/** The records as Linked Records shows them: an expense, an income, or a tax may be split. */
const withSplit = (records: LinkedRecordItem[]) =>
  records.map((record) => ({ ...record, splittable: splitTables.includes(record.table) }));

/**
 * Split dialog of a linked record: Add of the same table with the values of the record and the amount empty. The part
 * is above 0 and below the amount of the record.
 */
function SplitLinkedRecordDialog({
  transaction,
  record,
  onSplit,
  onClose,
}: {
  transaction: PrototypeTransaction;
  record: LinkedRecordItem;
  onSplit: (part: LinkedRecordItem) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState(record.label);
  const [description, setDescription] = useState(record.description ?? '');
  const [error, setError] = useState<string>();
  const accountText = `${transaction.institution} - ${transaction.account}`;

  const handleSplit = () => {
    const parsed = Number(amount);
    if (amount.trim() === '' || !Number.isFinite(parsed)) return setError('Original amount is required');
    if (parsed <= 0) return setError('Must be greater than 0');
    if (parsed >= record.original_amount) return setError(`Must be less than ${record.original_amount.toFixed(2)}`);
    onSplit({
      ...record,
      id: Math.floor(Math.random() * 9000) + 1000,
      original_amount: parsed,
      adds: Math.sign(record.adds) * parsed,
      description: description.trim() || null,
      label,
    });
  };

  return (
    <Dialog title={`Split ${tableSingular[record.table]}`} onClose={onClose}>
      <DialogBody>
        <FormStack>
          <LockedFieldsNotice message="Account, Date, and Currency follow the transaction." />
          <TextInput label="Account" value={accountText} onChange={() => {}} disabled />
          <DateField label="Date" required value={transaction.date} onChange={() => {}} disabled />
          <FormRow>
            <AmountInput
              label="Amount"
              required
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError(undefined);
              }}
              error={error}
            />
            <Select
              label="Currency"
              required
              value={transaction.original_currency}
              onChange={() => {}}
              disabled
              options={currencyOptions}
            />
          </FormRow>
          <Select
            label={labelFieldName[record.table]}
            required
            value={label}
            onChange={setLabel}
            options={labelOptionsByTable[record.table]}
          />
          <TextArea label="Description" value={description} onChange={setDescription} />
        </FormStack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" onClick={handleSplit}>
          Split
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

const reconciliationColumns: Column<PrototypeTransaction>[] = [
  { id: 'date', header: 'Date', kind: 'date', sortable: true },
  {
    id: 'account',
    header: 'Account',
    kind: 'text',
    sortable: true,
    value: (row) => `${row.institution} - ${row.account}`,
  },
  { id: 'original_amount', header: 'Amount', kind: 'amount', sortable: true },
  { id: 'original_currency', header: 'Currency', shortHeader: 'Ccy', kind: 'text', sortable: true },
  {
    id: 'linked',
    header: 'Linked',
    kind: 'text',
    render: (row) => {
      const { linked } = transactionSummary(row);
      if (row.records.length === 0) return <span className="text-text-faint">-</span>;
      return (
        <span className="font-numeric text-text-secondary">
          {`${formatAmount(Math.abs(linked))} / ${formatAmount(Math.abs(row.original_amount))} ${row.original_currency}`}
        </span>
      );
    },
  },
  { id: 'bank_description', header: 'Description', kind: 'longText', sortable: true },
  { id: 'bank_counterparty', header: 'Counterparty', kind: 'text', sortable: true, hidden: true },
  { id: 'bank_status', header: 'Bank Status', kind: 'text', sortable: true, hidden: true },
];

/** Interactive Reconciliation table prototype: Pending / Approved / Ignored status tabs and details panel. */
function ReconciliationPrototype() {
  const [transactions, setTransactions] = useState<PrototypeTransaction[]>(initialTransactions);
  const [tab, setTab] = useState<TransactionStatus>('pending');
  const [tick, setTick] = useState(10);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ReconciliationFilters>(emptyFilters);
  const [hidden, setHidden] = useState<string[]>(['bank_counterparty', 'bank_status']);
  const [sort, setSort] = useState<Sort | undefined>({ column: 'date', order: 'asc' });
  const [selection, setSelection] = useState<Selection>(noSelection);
  const [activeId, setActiveId] = useState<number | undefined>(undefined);
  const [newRecord, setNewRecord] = useState<{ txId: number; table: LinkTable } | null>(null);
  const [editingRecord, setEditingRecord] = useState<{ txId: number; record: LinkedRecordItem } | null>(null);
  const [splittingRecord, setSplittingRecord] = useState<{ txId: number; record: LinkedRecordItem } | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<{ txId: number; record: LinkedRecordItem } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: ToastTone;
    targetTab: TransactionStatus;
    txId?: number;
  } | null>(null);

  const openInTab = (targetTab: TransactionStatus, txId?: number) => {
    setTab(targetTab);
    setSelection(noSelection);
    setSort(targetTab === 'pending' ? { column: 'date', order: 'asc' } : undefined);
    setActiveId(txId);
  };

  const counts = transactions.reduce<Record<TransactionStatus, number>>(
    (acc, tx) => {
      acc[transactionSummary(tx).status] += 1;
      return acc;
    },
    { pending: 0, approved: 0, ignored: 0 },
  );

  const switchTab = (next: TransactionStatus) => {
    setTab(next);
    setSelection(noSelection);
    setSort(next === 'pending' ? { column: 'date', order: 'asc' } : undefined);
  };

  const tabRows = transactions.filter((tx) => {
    if (transactionSummary(tx).status !== tab) return false;
    const text = search.trim().toLowerCase();
    if (
      text &&
      ![
        tx.date,
        tx.institution,
        tx.account,
        tx.bank_description,
        tx.bank_counterparty ?? '',
        tx.original_currency,
      ].some((v) => v.toLowerCase().includes(text))
    ) {
      return false;
    }
    if (filters.flow.length > 0) {
      const flow: Flow = tx.original_amount >= 0 ? 'in' : 'out';
      if (!filters.flow.includes(flow)) return false;
    }
    if (filters.currencies.length > 0 && !filters.currencies.includes(tx.original_currency)) return false;
    if (filters.bankStatus.length > 0 && !filters.bankStatus.includes(tx.bank_status)) return false;
    return true;
  });

  const sortedRows = sort
    ? [...tabRows].sort((a, b) => {
        const sign = sort.order === 'asc' ? 1 : -1;
        const key = sort.column as keyof PrototypeTransaction;
        const [x, y] = [a[key] ?? '', b[key] ?? ''];
        return (x < y ? -1 : x > y ? 1 : 0) * sign;
      })
    : tab === 'pending'
      ? tabRows
      : [...tabRows].sort((a, b) => b.statusChangedAt - a.statusChangedAt || b.date.localeCompare(a.date));

  const ignoreIds = (ids: number[]) => {
    const targets = transactions.filter((tx) => ids.includes(tx.id));
    const ignorable = targets.filter((tx) => tx.records.length === 0);
    const ignored = ignorable.length;
    const skipped = targets.length - ignored;
    const stamp = tick;
    setTick(stamp + 1);
    const ignoredSet = new Set(ignorable.map((tx) => tx.id));
    setTransactions((prev) =>
      prev.map((tx) => (ignoredSet.has(tx.id) ? { ...tx, ignored: true, statusChangedAt: stamp } : tx)),
    );
    setSelection(noSelection);
    // If the open row just left this tab, automatically open the first remaining row (or close if none left).
    if (activeId !== undefined && ignoredSet.has(activeId)) {
      const nextFirst = sortedRows.find((row) => !ignoredSet.has(row.id));
      setActiveId(nextFirst?.id);
    }
    if (skipped > 0) {
      setNotice(`Ignored ${ignored} transaction${ignored === 1 ? '' : 's'}; skipped ${skipped} with linked records.`);
    }
    if (ignored > 0) {
      setToast({
        id: stamp,
        tone: 'neutral',
        message: ignored === 1 ? 'Transaction ignored' : `${ignored} transactions ignored`,
        targetTab: 'ignored',
        txId: ignored === 1 ? ignorable[0].id : undefined,
      });
    }
  };

  const restoreIds = (ids: number[]) => {
    const restorable = transactions.filter((tx) => ids.includes(tx.id) && tx.ignored);
    const restored = restorable.length;
    const stamp = tick;
    setTick(stamp + 1);
    const restoredSet = new Set(restorable.map((tx) => tx.id));
    setTransactions((prev) =>
      prev.map((tx) => (restoredSet.has(tx.id) ? { ...tx, ignored: false, statusChangedAt: 0 } : tx)),
    );
    setSelection(noSelection);
    if (activeId !== undefined && restoredSet.has(activeId)) {
      const nextFirst = sortedRows.find((row) => !restoredSet.has(row.id));
      setActiveId(nextFirst?.id);
    }
    if (restored > 0) {
      setToast({
        id: stamp,
        tone: 'warning',
        message: restored === 1 ? 'Transaction restored' : `${restored} transactions restored`,
        targetTab: 'pending',
        txId: restored === 1 ? restorable[0].id : undefined,
      });
    }
  };

  const selectedIds = () =>
    selection.all ? sortedRows.filter((row) => !selection.except.includes(row.id)).map((row) => row.id) : selection.ids;

  const activeTx = activeId === undefined ? undefined : transactions.find((tx) => tx.id === activeId);
  const activeSummary = activeTx ? transactionSummary(activeTx) : undefined;
  const dialogTx = newRecord ? transactions.find((tx) => tx.id === newRecord.txId) : undefined;
  const filtersChanged = filters.flow.length > 0 || filters.currencies.length > 0 || filters.bankStatus.length > 0;
  const count = selectedCount(selection, sortedRows.length);

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-body text-text-muted">
          Pending opens oldest first. Recently approved or ignored transactions appear at the top of their tab so they
          are easy to find and undo.
        </p>
        <Button
          variant="secondary"
          icon={RotateCcw}
          onClick={() => {
            setTransactions(initialTransactions);
            setTab('pending');
            setSort({ column: 'date', order: 'asc' });
            setSelection(noSelection);
            setActiveId(undefined);
            setNotice(null);
            setToast(null);
          }}
        >
          Reset prototype data
        </Button>
      </div>

      {notice && <MessageBox kind="warning">{notice}</MessageBox>}

      <Tabs
        label="Reconciliation status"
        align="start"
        value={tab}
        onChange={switchTab}
        tabs={[
          { value: 'pending', label: `Pending (${counts.pending})`, icon: Clock, tone: 'warning' },
          { value: 'approved', label: `Approved (${counts.approved})`, icon: CircleCheck, tone: 'success' },
          { value: 'ignored', label: `Ignored (${counts.ignored})`, icon: EyeOff, tone: 'neutral' },
        ]}
      >
        <div className="flex flex-col gap-4 pt-4">
          <DataToolbar<PrototypeTransaction>
            toolbar={{
              search,
              onSearchChange: (next) => {
                setSearch(next);
                setSelection(noSelection);
              },
              columns: { all: reconciliationColumns, hidden, onChange: setHidden },
              filters: {
                content: (
                  <>
                    <FilterGroup title="Flow" changed={filters.flow.length > 0}>
                      <ToggleGroup
                        type="multiple"
                        value={filters.flow}
                        onChange={(flow) => setFilters({ ...filters, flow })}
                        options={flowOptions}
                      />
                    </FilterGroup>
                    <FilterGroup title="Original Currency" changed={filters.currencies.length > 0}>
                      <ToggleGroup
                        type="multiple"
                        value={filters.currencies}
                        onChange={(currencies) => setFilters({ ...filters, currencies })}
                        options={currencyOptions}
                      />
                    </FilterGroup>
                    <FilterGroup title="Bank Status" changed={filters.bankStatus.length > 0}>
                      <ToggleGroup
                        type="multiple"
                        value={filters.bankStatus}
                        onChange={(bankStatus) => setFilters({ ...filters, bankStatus })}
                        options={bankStatusOptions}
                      />
                    </FilterGroup>
                  </>
                ),
                changed: filtersChanged,
                onReset: () => setFilters(emptyFilters),
              },
            }}
            selectionToolbar={
              tab === 'approved'
                ? undefined
                : {
                    selection,
                    total: sortedRows.length,
                    onChange: setSelection,
                    actions:
                      tab === 'pending' ? (
                        <Button variant="secondary" icon={EyeOff} toolbar onClick={() => ignoreIds(selectedIds())}>
                          {`Ignore (${count})`}
                        </Button>
                      ) : (
                        <Button variant="secondary" icon={RotateCcw} toolbar onClick={() => restoreIds(selectedIds())}>
                          {`Restore (${count})`}
                        </Button>
                      ),
                  }
            }
          />

          <DataTable
            label="Reconciliation"
            columns={reconciliationColumns}
            rows={sortedRows}
            sort={sort}
            onSortChange={setSort}
            total={sortedRows.length}
            selection={tab === 'approved' ? undefined : selection}
            onSelectionChange={tab === 'approved' ? undefined : setSelection}
            hidden={hidden}
            activeId={activeId}
            onRowClick={(row) => setActiveId(row.id)}
            onClearFilters={
              search || filtersChanged
                ? () => {
                    setSearch('');
                    setFilters(emptyFilters);
                  }
                : undefined
            }
          />
        </div>
      </Tabs>

      {activeTx && activeSummary && (
        <DetailsPanel
          title="Transaction Details"
          badge={<TransactionStatusBadge status={activeSummary.status} />}
          details={[
            { label: 'Date', value: <span className="font-numeric">{formatDate(activeTx.date)}</span> },
            { label: 'Institution', value: activeTx.institution },
            { label: 'Account', value: activeTx.account },
            {
              label: 'Amount',
              value: (
                <span className="font-numeric">
                  {`${formatAmount(activeTx.original_amount)} ${activeTx.original_currency}`}
                </span>
              ),
            },
            ...(activeTx.bank_original_amount !== null && activeTx.bank_original_currency !== null
              ? [
                  {
                    label: 'Operation Amount',
                    value: (
                      <span className="font-numeric">
                        {`${formatAmount(activeTx.bank_original_amount)} ${activeTx.bank_original_currency}`}
                      </span>
                    ),
                  },
                ]
              : []),
            { label: 'Description', value: activeTx.bank_description, longText: true },
            ...(activeTx.bank_counterparty ? [{ label: 'Counterparty', value: activeTx.bank_counterparty }] : []),
            { label: 'Bank Status', value: activeTx.bank_status },
          ]}
          relations={null}
          actions={
            activeSummary.status === 'pending' ? (
              <>
                <ActionMenu
                  items={recordMenuItems}
                  onSelect={(value) => setNewRecord({ txId: activeTx.id, table: value as LinkTable })}
                  trigger={
                    <Button variant="primary" icon={Plus}>
                      New record
                      <ChevronDown className="size-4" aria-hidden />
                    </Button>
                  }
                />
                <Button
                  variant="secondary"
                  icon={EyeOff}
                  disabled={activeTx.records.length > 0}
                  onClick={() => ignoreIds([activeTx.id])}
                >
                  Ignore
                </Button>
              </>
            ) : activeSummary.status === 'ignored' ? (
              <Button variant="secondary" icon={RotateCcw} onClick={() => restoreIds([activeTx.id])}>
                Restore
              </Button>
            ) : undefined
          }
          onClose={() => setActiveId(undefined)}
        >
          <TransactionRecordsSection
            status={activeSummary.status}
            amount={activeTx.original_amount}
            currency={activeTx.original_currency}
            linked={activeSummary.linked}
            remainder={activeSummary.remainder}
            records={withSplit(activeTx.records)}
            onOpenRecord={(record) =>
              setNotice(
                `Opened ${tableSingular[record.table]} "${record.label}" (${formatAmount(record.original_amount)} ${activeTx.original_currency}).`,
              )
            }
            onEditRecord={(record) => setEditingRecord({ txId: activeTx.id, record })}
            onSplitRecord={(record) => setSplittingRecord({ txId: activeTx.id, record })}
            onDeleteRecord={(record) => setDeletingRecord({ txId: activeTx.id, record })}
          />
        </DetailsPanel>
      )}

      {dialogTx && newRecord && (
        <NewRecordFromTransactionDialog
          transaction={dialogTx}
          table={newRecord.table}
          remainder={transactionSummary(dialogTx).remainder}
          onSave={(record) => {
            const stamp = tick;
            setTick(stamp + 1);
            const updatedTx: PrototypeTransaction = {
              ...dialogTx,
              records: [...dialogTx.records, record],
              statusChangedAt: stamp,
            };
            const becameApproved = transactionSummary(updatedTx).status === 'approved';
            setTransactions((prev) => prev.map((tx) => (tx.id === dialogTx.id ? updatedTx : tx)));
            setNewRecord(null);
            if (becameApproved) {
              const nextFirst = sortedRows.find((row) => row.id !== dialogTx.id);
              setActiveId(nextFirst?.id);
              setToast({
                id: stamp,
                tone: 'success',
                message: 'Transaction approved',
                targetTab: 'approved',
                txId: dialogTx.id,
              });
            } else {
              setActiveId(dialogTx.id);
              setNotice(
                `Created ${tableSingular[record.table]} (${formatAmount(record.original_amount)} ${dialogTx.original_currency}). Details stay open with updated remainder.`,
              );
            }
          }}
          onClose={() => setNewRecord(null)}
        />
      )}

      {editingRecord &&
        (() => {
          const tx = transactions.find((item) => item.id === editingRecord.txId);
          if (!tx) return null;
          return (
            <EditLinkedRecordDialog
              transaction={tx}
              record={editingRecord.record}
              onSave={(updated) => {
                setTransactions((prev) =>
                  prev.map((item) =>
                    item.id === tx.id
                      ? {
                          ...item,
                          records: item.records.map((rec) =>
                            rec.table === updated.table && rec.id === updated.id && rec.direction === updated.direction
                              ? updated
                              : rec,
                          ),
                        }
                      : item,
                  ),
                );
                setEditingRecord(null);
                setNotice(`Updated ${tableSingular[updated.table]} "${updated.label}".`);
              }}
              onClose={() => setEditingRecord(null)}
            />
          );
        })()}

      {splittingRecord &&
        (() => {
          const tx = transactions.find((item) => item.id === splittingRecord.txId);
          if (!tx) return null;
          const { record } = splittingRecord;
          const same = (rec: LinkedRecordItem) =>
            rec.table === record.table && rec.id === record.id && rec.direction === record.direction;
          return (
            <SplitLinkedRecordDialog
              transaction={tx}
              record={record}
              onSplit={(part) => {
                const rest = record.original_amount - part.original_amount;
                setTransactions((prev) =>
                  prev.map((item) =>
                    item.id === tx.id
                      ? {
                          ...item,
                          records: [
                            ...item.records.map((rec) =>
                              same(rec) ? { ...rec, original_amount: rest, adds: Math.sign(rec.adds) * rest } : rec,
                            ),
                            part,
                          ],
                        }
                      : item,
                  ),
                );
                setSplittingRecord(null);
                setNotice(
                  `Split ${formatAmount(part.original_amount)} ${tx.original_currency} off ${tableSingular[record.table]} "${record.label}". The transaction keeps its status.`,
                );
              }}
              onClose={() => setSplittingRecord(null)}
            />
          );
        })()}

      {deletingRecord &&
        (() => {
          const tx = transactions.find((item) => item.id === deletingRecord.txId);
          if (!tx) return null;
          const { record } = deletingRecord;
          return (
            <ConfirmDeleteDialog
              count={1}
              name={`${tableSingular[record.table]} ${record.label} (${formatAmount(record.original_amount)} ${tx.original_currency})`}
              onDelete={() => {
                const wasApproved = transactionSummary(tx).status === 'approved';
                const updatedTx: PrototypeTransaction = {
                  ...tx,
                  records: tx.records.filter(
                    (rec) =>
                      !(rec.table === record.table && rec.id === record.id && rec.direction === record.direction),
                  ),
                };
                const stamp = tick;
                setTick(stamp + 1);
                setTransactions((prev) => prev.map((item) => (item.id === tx.id ? updatedTx : item)));
                setDeletingRecord(null);
                if (wasApproved && tab === 'approved') {
                  const nextFirst = sortedRows.find((row) => row.id !== tx.id);
                  setActiveId(nextFirst?.id);
                  setToast({
                    id: stamp,
                    tone: 'warning',
                    message: 'Record deleted: transaction moved to Pending',
                    targetTab: 'pending',
                    txId: tx.id,
                  });
                }
                return Promise.resolve(null);
              }}
              onClose={() => setDeletingRecord(null)}
            />
          );
        })()}

      {toast && (
        <Toast
          key={toast.id}
          tone={toast.tone}
          icon={toast.tone === 'success' ? CircleCheck : toast.tone === 'warning' ? RotateCcw : EyeOff}
          message={toast.message}
          action={{
            label: toast.txId !== undefined ? 'Open' : 'View',
            onClick: () => openInTab(toast.targetTab, toast.txId),
          }}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}

const noop = () => {};

type DialogDemo = 'newExpense' | 'newTax' | 'newRefund' | 'editLinked' | 'splitLinked' | null;

/** Full gallery prototype for Transaction Links (Stage 1). */
export function TransactionLinksPage() {
  const [openDialog, setOpenDialog] = useState<DialogDemo>(null);
  const [dialogFeedback, setDialogFeedback] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-10">
      <Section title="Status badges" className="flex-col items-start gap-4">
        <Example title="Details panel (soft)">
          <div className="flex flex-wrap gap-3">
            <TransactionStatusBadge status="pending" variant="soft" />
            <TransactionStatusBadge status="approved" variant="soft" />
            <TransactionStatusBadge status="ignored" variant="soft" />
          </div>
        </Example>
        <Example title="Table column (dot + label)">
          <div className="flex flex-wrap gap-4">
            <TransactionStatusBadge status="pending" variant="dot" />
            <TransactionStatusBadge status="approved" variant="dot" />
            <TransactionStatusBadge status="ignored" variant="dot" />
          </div>
        </Example>
      </Section>

      <Section title="Reconciliation table" className="items-stretch">
        <ReconciliationPrototype />
      </Section>

      <Section title="Transaction details: Linked Records section" className="flex-col items-stretch gap-6">
        <Example title="Pending: partially linked (-105.00 EUR with 100.00 expense)">
          <div className="relative h-140 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="pending" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-02</span> },
                { label: 'Account', value: 'Monobank - Black •• 1234' },
                { label: 'Amount', value: <span className="font-numeric">-105.00 EUR</span> },
                { label: 'Description', value: 'AMAZON EU S.A.R.L. LUXEMBOURG', longText: true },
              ]}
              relations={null}
              actions={
                <>
                  <ActionMenu
                    items={recordMenuItems}
                    onSelect={noop}
                    trigger={
                      <Button variant="primary" icon={Plus}>
                        New record
                        <ChevronDown className="size-4" aria-hidden />
                      </Button>
                    }
                  />
                  <Button variant="secondary" icon={EyeOff} disabled>
                    Ignore
                  </Button>
                </>
              }
              onClose={noop}
            >
              <TransactionRecordsSection
                status="pending"
                amount={-105}
                currency="EUR"
                linked={-100}
                remainder={-5}
                records={[
                  {
                    table: 'expenses',
                    id: 101,
                    original_amount: 100,
                    adds: -100,
                    description: 'USB-C hub and cables',
                    label: 'Electronics',
                  },
                ]}
                onOpenRecord={noop}
                onEditRecord={noop}
                onDeleteRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>

        <Example title="Pending: salary with withheld tax left (+800.00 EUR with 1,000.00 income)">
          <div className="relative h-136 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="pending" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-08</span> },
                { label: 'Account', value: 'Wise - Euro' },
                { label: 'Amount', value: <span className="font-numeric">800.00 EUR</span> },
                { label: 'Description', value: 'ACME CORP MARCH SALARY NET', longText: true },
              ]}
              relations={null}
              actions={
                <>
                  <ActionMenu
                    items={recordMenuItems}
                    onSelect={noop}
                    trigger={
                      <Button variant="primary" icon={Plus}>
                        New record
                        <ChevronDown className="size-4" aria-hidden />
                      </Button>
                    }
                  />
                  <Button variant="secondary" icon={EyeOff} disabled>
                    Ignore
                  </Button>
                </>
              }
              onClose={noop}
            >
              <TransactionRecordsSection
                status="pending"
                amount={800}
                currency="EUR"
                linked={1000}
                remainder={-200}
                records={[
                  {
                    table: 'incomes',
                    id: 201,
                    original_amount: 1000,
                    adds: 1000,
                    description: 'Gross monthly salary',
                    label: 'Salary',
                  },
                ]}
                onOpenRecord={noop}
                onEditRecord={noop}
                onDeleteRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>

        <Example title="Approved: records add up to the transaction (-105.00 EUR)">
          <div className="relative h-148 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="approved" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-02</span> },
                { label: 'Account', value: 'Monobank - Black •• 1234' },
                { label: 'Amount', value: <span className="font-numeric">-105.00 EUR</span> },
                { label: 'Description', value: 'AMAZON EU S.A.R.L. LUXEMBOURG', longText: true },
              ]}
              relations={null}
              onClose={noop}
            >
              <TransactionRecordsSection
                status="approved"
                amount={-105}
                currency="EUR"
                linked={-105}
                remainder={0}
                records={[
                  {
                    table: 'expenses',
                    id: 101,
                    original_amount: 100,
                    adds: -100,
                    description: 'USB-C hub and cables',
                    label: 'Electronics',
                    splittable: true,
                  },
                  {
                    table: 'commissions',
                    id: 301,
                    original_amount: 5,
                    adds: -5,
                    description: 'Card FX fee',
                    label: 'Card FX',
                  },
                ]}
                onOpenRecord={noop}
                onEditRecord={noop}
                onSplitRecord={noop}
                onDeleteRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>

        <Example title="Approved: after Split of 30.00 off the expense, the transaction stays approved">
          <div className="relative h-160 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="approved" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-02</span> },
                { label: 'Account', value: 'Monobank - Black •• 1234' },
                { label: 'Amount', value: <span className="font-numeric">-105.00 EUR</span> },
                { label: 'Description', value: 'AMAZON EU S.A.R.L. LUXEMBOURG', longText: true },
              ]}
              relations={null}
              onClose={noop}
            >
              <TransactionRecordsSection
                status="approved"
                amount={-105}
                currency="EUR"
                linked={-105}
                remainder={0}
                records={[
                  {
                    table: 'expenses',
                    id: 101,
                    original_amount: 70,
                    adds: -70,
                    description: 'USB-C hub and cables',
                    label: 'Electronics',
                    splittable: true,
                  },
                  {
                    table: 'commissions',
                    id: 301,
                    original_amount: 5,
                    adds: -5,
                    description: 'Card FX fee',
                    label: 'Card FX',
                  },
                  {
                    table: 'expenses',
                    id: 102,
                    original_amount: 30,
                    adds: -30,
                    description: 'USB-C hub and cables',
                    label: 'Accessories',
                    splittable: true,
                  },
                ]}
                onOpenRecord={noop}
                onEditRecord={noop}
                onSplitRecord={noop}
                onDeleteRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>

        <Example title="Ignored: 0.00 EUR card verification check, with its History">
          <div className="relative h-140 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="ignored" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-14</span> },
                { label: 'Account', value: 'Monobank - Black •• 1234' },
                { label: 'Amount', value: <span className="font-numeric">0.00 EUR</span> },
                { label: 'Description', value: 'CARD VERIFICATION CHECK' },
              ]}
              relations={null}
              actions={
                <Button variant="secondary" icon={RotateCcw} onClick={noop}>
                  Restore
                </Button>
              }
              history={[
                {
                  key: 'ignored',
                  title: 'Transaction',
                  time: '2026-03-14 18:10',
                  operation: 'Ignored · Automatic · Rule: Card checks',
                  changes: [],
                },
                {
                  key: 'import-1',
                  title: 'monobank-march.csv',
                  time: '2026-03-14 18:10',
                  operation: 'Created',
                  changes: [],
                },
              ]}
              onClose={noop}
            >
              <TransactionRecordsSection
                status="ignored"
                amount={0}
                currency="EUR"
                linked={0}
                remainder={0}
                records={[]}
              />
            </DetailsPanel>
          </div>
        </Example>
        <Example title="Transactions page (read-only): with Related Records, Linked Records, and History">
          <div className="relative h-200 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Transaction Details"
              badge={<TransactionStatusBadge status="approved" />}
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-02</span> },
                { label: 'Account', value: 'Monobank - Black •• 1234' },
                { label: 'Amount', value: <span className="font-numeric">-105.00 EUR</span> },
                { label: 'Description', value: 'AMAZON EU S.A.R.L. LUXEMBOURG', longText: true },
              ]}
              relations={[{ key: 'statement_imports', label: '2 statements', onOpen: noop }]}
              history={[
                {
                  key: 'created-commissions-301',
                  title: 'Commission · Card FX · 5.00',
                  time: '2026-04-01 09:12',
                  operation: 'Created · Manual',
                  changes: [],
                },
                {
                  key: 'edited-expenses-101',
                  title: 'Expense · Electronics · 100.00',
                  time: '2026-04-01 09:10',
                  operation: 'Edited',
                  changes: [],
                },
                {
                  key: 'created-expenses-101',
                  title: 'Expense · Electronics · 100.00',
                  time: '2026-03-31 18:41',
                  operation: 'Created · Automatic · Rules: Amazon, Online shops',
                  changes: [],
                },
                {
                  key: 'import-2',
                  title: 'monobank-march.csv',
                  time: '2026-03-31 18:40',
                  operation: 'Created',
                  changes: [],
                },
              ]}
              onDelete={noop}
              onClose={noop}
            >
              <TransactionRecordsSection
                status="approved"
                amount={-105}
                currency="EUR"
                linked={-105}
                remainder={0}
                records={[
                  {
                    table: 'expenses',
                    id: 101,
                    original_amount: 100,
                    adds: -100,
                    description: 'USB-C hub and cables',
                    label: 'Electronics',
                  },
                  {
                    table: 'commissions',
                    id: 301,
                    original_amount: 5,
                    adds: -5,
                    description: 'Card FX fee',
                    label: 'Card FX',
                  },
                ]}
                onOpenRecord={noop}
              />
            </DetailsPanel>
          </div>
        </Example>
      </Section>

      <Section title="Record details: Transaction section" className="flex-col items-stretch gap-6">
        <Example title="Expense with Operation Amount (45.00 EUR on a 1,152.30 CZK record)">
          <div className="relative h-124 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Expense Details"
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-05</span> },
                { label: 'Account', value: 'Monobank: Koruna' },
                { label: 'Original Amount', value: <span className="font-numeric">1,152.30 CZK</span> },
                { label: 'Category', value: 'Food' },
              ]}
              relations={null}
              onEdit={noop}
              action={{ label: 'Split', icon: Split, onClick: noop }}
              onDelete={noop}
              onClose={noop}
            >
              <RecordTransactionSection
                transaction={{
                  id: 2,
                  bank_description: 'ALBERT HYPERMARKET PRAGUE',
                  bank_counterparty: 'Albert',
                  bank_original_amount: 45,
                  bank_original_currency: 'EUR',
                }}
                onOpen={noop}
              />
            </DetailsPanel>
          </div>
        </Example>

        <Example title="Income without Operation Amount (980.00 EUR wire)">
          <div className="relative h-112 transform-gpu overflow-hidden rounded-lg border border-border">
            <DetailsPanel
              title="Income Details"
              details={[
                { label: 'Date', value: <span className="font-numeric">2026-03-09</span> },
                { label: 'Account', value: 'Wise - Euro' },
                { label: 'Original Amount', value: <span className="font-numeric">980.00 EUR</span> },
                { label: 'Category', value: 'Freelance' },
              ]}
              relations={null}
              onEdit={noop}
              onDelete={noop}
              onClose={noop}
            >
              <RecordTransactionSection
                transaction={{
                  id: 7,
                  bank_description: 'CLIENT INVOICE #412 WIRE',
                  bank_counterparty: 'Studio North GmbH',
                  bank_original_amount: null,
                  bank_original_currency: null,
                }}
                onOpen={noop}
              />
            </DetailsPanel>
          </div>
        </Example>
      </Section>

      <Section title="Locked fields & dialogs" className="flex-col items-start gap-6">
        <div className="grid w-full max-w-2xl grid-cols-1 gap-4">
          <Example title="Locked fields notice (New record mode)">
            <LockedFieldsNotice message="Account, Date, and Currency follow the transaction." />
          </Example>
          <Example title="Locked fields notice (Edit mode)">
            <LockedFieldsNotice message="Account, Date, and Currency follow the linked transaction." />
          </Example>
        </div>

        <Example title="Interactive dialogs">
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setOpenDialog('newExpense')}>
              New Expense (-45.00 EUR)
            </Button>
            <Button variant="secondary" onClick={() => setOpenDialog('newTax')}>
              New Tax from salary (+800.00 / +1,000.00)
            </Button>
            <Button variant="secondary" onClick={() => setOpenDialog('newRefund')}>
              New Refund Expense (+12.00 EUR)
            </Button>
            <Button variant="secondary" onClick={() => setOpenDialog('editLinked')}>
              Edit linked Expense
            </Button>
            <Button variant="secondary" onClick={() => setOpenDialog('splitLinked')}>
              Split linked Expense
            </Button>
          </div>
          {dialogFeedback && <p className="font-body text-text-secondary">{dialogFeedback}</p>}
        </Example>

        <Example title="Bulk Update notice">
          <div className="w-full max-w-xl">
            <MessageBox kind="warning">Skipped the locked fields of 3 linked records</MessageBox>
          </div>
        </Example>

        {openDialog === 'newExpense' && (
          <NewRecordFromTransactionDialog
            transaction={initialTransactions[1]}
            table="expenses"
            remainder={-45}
            onSave={(record) => {
              setDialogFeedback(`Saved Expense: ${formatAmount(record.original_amount)} EUR (${record.label})`);
              setOpenDialog(null);
            }}
            onClose={() => setOpenDialog(null)}
          />
        )}
        {openDialog === 'newTax' && (
          <NewRecordFromTransactionDialog
            transaction={initialTransactions[2]}
            table="taxes"
            remainder={-200}
            onSave={(record) => {
              setDialogFeedback(`Saved Tax: ${formatAmount(record.original_amount)} EUR (${record.label})`);
              setOpenDialog(null);
            }}
            onClose={() => setOpenDialog(null)}
          />
        )}
        {openDialog === 'newRefund' && (
          <NewRecordFromTransactionDialog
            transaction={initialTransactions[3]}
            table="expenses"
            remainder={12}
            onSave={(record) => {
              setDialogFeedback(`Saved Refund Expense: ${formatAmount(record.original_amount)} EUR (${record.label})`);
              setOpenDialog(null);
            }}
            onClose={() => setOpenDialog(null)}
          />
        )}
        {openDialog === 'splitLinked' && (
          <SplitLinkedRecordDialog
            transaction={initialTransactions[0]}
            record={initialTransactions[0].records[0]}
            onSplit={(part) => {
              setDialogFeedback(`Split Expense: ${formatAmount(part.original_amount)} EUR (${part.label})`);
              setOpenDialog(null);
            }}
            onClose={() => setOpenDialog(null)}
          />
        )}
        {openDialog === 'editLinked' && (
          <EditLinkedRecordDialog
            transaction={initialTransactions[0]}
            record={initialTransactions[0].records[0]}
            onSave={(updated) => {
              setDialogFeedback(`Saved Expense: ${updated.label} (${updated.description ?? 'no description'})`);
              setOpenDialog(null);
            }}
            onClose={() => setOpenDialog(null)}
          />
        )}
      </Section>
    </div>
  );
}
