import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type {
  LinkedRecord,
  Proposal,
  TransactionApproval,
  TransactionHistoryEntry,
  TransactionStatus,
  UndoApprovalCounts,
} from '@services';
import { ReconciliationPage } from '../../../src/pages/ReconciliationPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { formatDateTime } from '../../../src/format/formatters';
import { ReportShownContext } from '../../../src/components/reports';

type TransactionRow = Awaited<ReturnType<Api['transactions']['list']>>['items'][number];
type ListRequest = {
  status?: TransactionStatus[];
  id?: number[];
  sortBy?: string;
  sortOrder?: string;
  page?: number;
  size?: number;
};

/** A transaction of 2025 on the Monobank card Black, 45.00 EUR out. */
const transaction = (id: number, fields: Partial<TransactionRow> = {}): TransactionRow => ({
  id,
  date: '2025-03-10',
  time: null,
  utc_datetime: null,
  statement_position: null,
  sequence: 1,
  account_id: 1,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  account_name: 'Black',
  account_number: '26201234',
  iban: null,
  account_currency: 'EUR',
  account_status: 'active',
  ignored_at: null,
  records: 0,
  linked_amount: 0,
  status: 'pending',
  review: null,
  status_at: null,
  original_amount: -45,
  original_currency: 'EUR',
  amount: -45,
  currency: 'EUR',
  rate_match: 'exact',
  bank_description: `Payment ${id}`,
  bank_transaction_id: null,
  bank_variable_symbol: null,
  bank_constant_symbol: null,
  bank_specific_symbol: null,
  bank_reference: null,
  bank_status: 'Done',
  bank_direction: null,
  bank_transaction_type: null,
  bank_counterparty: 'Grocery Store',
  bank_counterparty_account: null,
  bank_original_amount: null,
  bank_original_currency: null,
  bank_exchange_rate: null,
  bank_balance_after: null,
  bank_category: null,
  bank_commission_amount: null,
  bank_commission_currency: null,
  bank_commission_description: null,
  bank_commission_type: null,
  bank_counterparty_amount: null,
  bank_counterparty_currency: null,
  bank_external_commission: null,
  bank_asset: null,
  bank_quantity: null,
  bank_price: null,
  created_at: 0,
  updated_at: 0,
  origin: 'imported',
  proposal: null,
  approval_source: null,
  approval_edited: false,
  ...fields,
});

/** What an undo does: by default it undoes one expense. */
const undoCounts = (values: Partial<UndoApprovalCounts> = {}): UndoApprovalCounts => ({
  undone: 1,
  restored: 0,
  linked: 0,
  edited: 0,
  recategorized: 0,
  replaced: 0,
  kept: 0,
  manual: 0,
  records: [{ table: 'expenses', count: 1, currencies: [] }],
  ...values,
});

/**
 * A backend of transactions and their expenses in memory: the status of a transaction is worked out from its
 * expenses, as the view does, and the stubs of the page read and write it.
 */
function backend(initial: TransactionRow[], linked: Record<number, number[]> = {}) {
  const transactions = initial.map((row) => ({ ...row }));
  let next = 100;
  let clock = 1;
  const expenses: { id: number; transaction_id: number; amount: number; at: number }[] = [];
  for (const [id, amounts] of Object.entries(linked))
    for (const amount of amounts) expenses.push({ id: next++, transaction_id: Number(id), amount, at: clock++ });
  const recordsOf = (id: number) => expenses.filter((expense) => expense.transaction_id === id);
  const row = (stored: TransactionRow): TransactionRow => {
    const own = recordsOf(stored.id);
    const linkedAmount = own.reduce((sum, expense) => sum - expense.amount, 0);
    const status: TransactionStatus =
      stored.ignored_at !== null
        ? 'ignored'
        : own.length > 0 && Math.abs(linkedAmount - stored.original_amount) < 0.005 && !stored.review
          ? 'approved'
          : 'pending';
    const latest = own.reduce<number | null>((at, expense) => Math.max(at ?? 0, expense.at), null);
    return {
      ...stored,
      records: own.length,
      linked_amount: linkedAmount,
      status,
      status_at: stored.ignored_at ?? latest,
      approval_source: status === 'pending' ? null : (stored.approval_source ?? 'manual'),
    };
  };
  const rows = () => transactions.map(row);
  /** The ids of a selection: picked one by one, or the rows of the filter of the page without the unticked ones. */
  const idsOf = (selection: number[] | { status?: TransactionStatus[]; excludeIds?: number[] }) =>
    Array.isArray(selection)
      ? selection
      : rows()
          .filter((each) => selection.status?.includes(each.status) && !selection.excludeIds?.includes(each.id))
          .map((each) => each.id);
  const records = (id: number) => {
    const stored = row(transactions.find((each) => each.id === id) as TransactionRow);
    const items: LinkedRecord[] = recordsOf(id).map((expense) => ({
      table: 'expenses',
      id: expense.id,
      original_amount: expense.amount,
      adds: -expense.amount,
      description: null,
      label: 'Food',
      created_at: 0,
      updated_at: null,
      splittable: true,
    }));
    return {
      status: stored.status,
      amount: stored.original_amount,
      currency: stored.original_currency,
      linked: stored.linked_amount,
      remainder: stored.original_amount - stored.linked_amount,
      records: items,
    };
  };
  /** The history of a transaction: its import, a record per expense, the last one first, and its ignore. */
  const history = (id: number): TransactionHistoryEntry[] => {
    const stored = transactions.find((each) => each.id === id);
    return [
      ...(stored?.ignored_at != null
        ? [{ kind: 'ignored' as const, at: stored.ignored_at, source: 'manual' as const, rules: [] }]
        : []),
      ...recordsOf(id)
        .reverse()
        .map((expense) => ({
          kind: 'record' as const,
          at: expense.at,
          operation: 'created' as const,
          record: { table: 'expenses' as const, id: expense.id, label: 'Food', original_amount: expense.amount },
          source: 'manual' as const,
          rules: [],
        })),
      {
        kind: 'import' as const,
        at: 0,
        statement_import_id: 1,
        file_name: 'march.csv',
        imported_at: 0,
        operation: 'created' as const,
        changes: [],
      },
    ];
  };
  const list = vi.fn((request: ListRequest) => {
    let items = rows();
    if (request.status) items = items.filter((each) => request.status?.includes(each.status));
    if (request.id) items = items.filter((each) => request.id?.includes(each.id));
    items.sort((a, b) =>
      request.sortBy === 'status_at'
        ? (b.status_at ?? 0) - (a.status_at ?? 0)
        : request.sortOrder === 'asc'
          ? a.date.localeCompare(b.date) || a.id - b.id
          : b.date.localeCompare(a.date) || b.id - a.id,
    );
    const size = request.size ?? 10;
    const page = request.page ?? 1;
    const total = items.length;
    items = items.slice((page - 1) * size, page * size);
    return Promise.resolve({ items, total, totalPages: Math.max(1, Math.ceil(total / size)), page, size });
  });
  const stubs = {
    currencies: {
      defaultCodes: () => Promise.resolve(['EUR']),
      list: () =>
        Promise.resolve({
          items: [{ id: 1, code: 'EUR', name: 'Euro', symbol: '€', default: true, priority: 1 }],
          total: 1,
          totalPages: 1,
          page: 1,
          size: 1,
        }),
    },
    cards: { choices: () => Promise.resolve([]) },
    accounts: {
      choices: () =>
        Promise.resolve([
          {
            id: 1,
            institution_id: 1,
            institution_name: 'Monobank',
            institution_kind: 'bank' as const,
            name: 'Black',
            label: 'Monobank - Black •• 1234',
            currency: 'EUR',
            type: 'card' as const,
            account_number: '26201234',
            status: 'active' as const,
            created_at: 0,
            updated_at: 0,
            origin: 'manual' as const,
          },
        ]),
    },
    institutions: { choices: () => Promise.resolve([]) },
    statementImports: { choices: () => Promise.resolve([]) },
    categories: {
      choices: () =>
        Promise.resolve([
          {
            id: 1,
            name: 'Food',
            mandatory: false,
            regular: false,
            color: '#2563eb',
            icon: 'tag' as const,
            created_at: 0,
            updated_at: 0,
            origin: 'manual' as const,
          },
        ]),
    },
    transactions: {
      list: list as never,
      originalCurrencies: () => Promise.resolve(['EUR']),
      options: () => Promise.resolve([]),
      filledColumns: () => Promise.resolve([]),
      statusCounts: vi.fn(() =>
        Promise.resolve({
          pending: rows().filter((each) => each.status === 'pending').length,
          approved: rows().filter((each) => each.status === 'approved').length,
          ignored: rows().filter((each) => each.status === 'ignored').length,
        }),
      ),
      ignore: vi.fn((selection: Parameters<typeof idsOf>[0]) => {
        const ids = idsOf(selection);
        const kept = rows().filter((each) => ids.includes(each.id) && each.records === 0);
        for (const each of kept) {
          const stored = transactions.find((candidate) => candidate.id === each.id) as TransactionRow;
          stored.ignored_at = clock++;
        }
        return Promise.resolve({
          ok: true as const,
          data: { ignored: kept.length, skipped: ids.length - kept.length },
        });
      }) as never,
      restore: vi.fn((selection: Parameters<typeof idsOf>[0]) => {
        const ids = idsOf(selection);
        const kept = transactions.filter((each) => ids.includes(each.id) && each.ignored_at !== null);
        for (const stored of kept) stored.ignored_at = null;
        return Promise.resolve({ restored: kept.length });
      }) as never,
    },
    approvals: {
      ruleChoices: vi.fn(() => Promise.resolve([] as { id: number; name: string }[])),
      of: vi.fn((id: number): Promise<TransactionApproval | null> => {
        void id;
        return Promise.resolve(null);
      }),
      undoCounts: vi.fn(() => Promise.resolve(undoCounts())),
      undo: vi.fn(
        () =>
          Promise.resolve({ ok: true as const, data: { ...undoCounts(), status: 'pending' } }) as ReturnType<
            Api['approvals']['undo']
          >,
      ),
    },
    transactionHistory: { of: vi.fn((id: number) => Promise.resolve(history(id))) },
    transactionLinks: {
      records: (id: number) => Promise.resolve({ ok: true as const, data: records(id) }),
      defaults: (id: number) => {
        const { remainder } = records(id);
        return Promise.resolve({
          ok: true as const,
          data: { date: '2025-03-10', original_currency: 'EUR', account_id: 1, original_amount: -remainder },
        });
      },
      create: vi.fn((id: number, _table: string, input: Record<string, unknown>) => {
        expenses.push({ id: next++, transaction_id: id, amount: input.original_amount as number, at: clock++ });
        return Promise.resolve({ ok: true as const, data: { id: next - 1 } });
      }) as never,
      // A part below the amount of the expense is split off it; another one fails on the amount.
      split: vi.fn((_table: string, id: number, input: Record<string, unknown>) => {
        const stored = expenses.find((expense) => expense.id === id) as (typeof expenses)[number];
        const amount = input.original_amount as number;
        if (amount >= stored.amount)
          return Promise.resolve({
            ok: false as const,
            issues: [{ field: 'original_amount', message: `Must be less than ${stored.amount.toFixed(2)}` }],
          });
        stored.amount -= amount;
        expenses.push({ id: next++, transaction_id: stored.transaction_id, amount, at: clock++ });
        return Promise.resolve({ ok: true as const, data: { id: next - 1 } });
      }) as never,
    },
    expenses: {
      originalCurrencies: () => Promise.resolve(['EUR']),
      options: () => Promise.resolve([]),
      list: ((options: { transaction_id?: number[] }) => {
        const items = expenses
          .filter((expense) => options.transaction_id?.includes(expense.transaction_id))
          .map((expense) => ({
            id: expense.id,
            date: '2025-03-10',
            original_amount: expense.amount,
            original_currency: 'EUR',
            category_id: 1,
            mandatory: false,
            regular: false,
            subscription: false,
            account_id: 1,
            description: null,
            refund_of_id: null,
            transaction_id: expense.transaction_id,
          }));
        return Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 100 });
      }) as never,
      update: ((id: number, input: Record<string, unknown>) => {
        const stored = expenses.find((expense) => expense.id === id);
        if (stored && typeof input.original_amount === 'number') stored.amount = input.original_amount;
        if (stored) stored.at = clock++;
        return Promise.resolve({ ok: true as const, data: { id } });
      }) as never,
      batchDelete: ((ids: number[]) => {
        for (const id of ids)
          expenses.splice(
            expenses.findIndex((expense) => expense.id === id),
            1,
          );
        return Promise.resolve({ ok: true as const, data: { deleted: ids.length, failed: 0, errors: [] } });
      }) as never,
    },
  };
  installFakeApi(stubs as never);
  return { list, stubs };
}

/** The page for 2025 in EUR. */
const page = () => (
  <ReconciliationPage
    scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: true }}
    onWrite={() => {}}
  />
);

type Screen = Awaited<ReturnType<typeof render>>;

/** The details panel of the page. */
const details = (screen: Screen) => screen.getByRole('complementary', { name: 'Transaction Details' });

/** The table of the page. */
const table = (screen: Screen) => screen.getByRole('table', { name: 'Reconciliation' });

/** Opens the details of the row of this description. */
const openRow = async (screen: Screen, description: string) => {
  await table(screen).getByText(description).click();
  await expect.element(details(screen).getByText(description)).toBeVisible();
};

/** Opens Add Expense from New record of the open details. */
const addExpense = async (screen: Screen) => {
  await details(screen).getByRole('button', { name: 'New record' }).click();
  await browser.getByRole('menuitem', { name: 'Expense' }).click();
  return screen.getByRole('dialog', { name: 'Add Expense' });
};

/** Saves Add Expense with the category Food and this amount. */
const saveExpense = async (screen: Screen, amount: string) => {
  const dialog = await addExpense(screen);
  await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill(amount);
  await dialog.getByRole('combobox', { name: 'Category *' }).click();
  await browser.getByRole('option', { name: 'Food' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect.element(dialog).not.toBeInTheDocument();
};

describe('Reconciliation page', () => {
  it('the page opens on Pending, oldest first, with the count of every tab', async () => {
    const { list } = backend(
      [transaction(1, { date: '2025-03-12' }), transaction(2, { date: '2025-03-01' }), transaction(3)],
      { 3: [45] },
    );
    const screen = await render(page());

    await expect.element(screen.getByRole('tab', { name: 'Pending (2)' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(screen.getByRole('tab', { name: 'Approved (1)' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Ignored (0)' })).toBeVisible();
    await expect.element(table(screen).getByText('Payment 2')).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ status: ['pending'], sortBy: 'sequence', sortOrder: 'asc' });
    // The page shows no summary, so it asks for none.
    expect(list.mock.lastCall?.[0]).toMatchObject({ summary: false });
    const descriptions = table(screen)
      .getByRole('row')
      .elements()
      .slice(1)
      .map((row) => row.textContent);
    expect(descriptions[0]).toContain('Payment 2');
    expect(descriptions[1]).toContain('Payment 1');
  });

  it('Approved and Ignored are sorted by what changed last', async () => {
    const { list } = backend([transaction(1), transaction(2), transaction(3, { ignored_at: 5 })], {
      1: [45],
      2: [45],
    });
    const screen = await render(page());
    await expect.element(screen.getByRole('tab', { name: 'Approved (2)' })).toBeVisible();

    await screen.getByRole('tab', { name: 'Approved (2)' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({
        status: ['approved'],
        sortBy: 'status_at',
        sortOrder: 'desc',
      });
    const first = () => table(screen).getByRole('row').nth(1).element().textContent;
    await expect.poll(first).toContain('Payment 2');

    await screen.getByRole('tab', { name: 'Ignored (1)' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['ignored'], sortBy: 'status_at' });
  });

  it('the table has no actions on a row; Ignore is offered for the selection on Pending and Restore on Ignored', async () => {
    const { stubs } = backend([transaction(1), transaction(2, { ignored_at: 3 })]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await expect.element(table(screen).getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await expect.element(table(screen).getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Ignore', exact: true }).click();
    await expect.poll(() => (stubs.transactions.ignore as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);

    await screen.getByRole('tab', { name: /Ignored/ }).click();
    await expect.element(table(screen).getByText('Payment 2')).toBeVisible();
    await table(screen).getByRole('checkbox').last().click();
    await expect.element(screen.getByRole('button', { name: /^Restore \(\d\)$/ })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: /^Undo/ })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: /^Ignore/ })).not.toBeInTheDocument();
  });

  it('the details show the bank fields with values, New record, Linked Records, and History as the last section, without statements', async () => {
    backend([transaction(1)]);
    const screen = await render(page());

    await openRow(screen, 'Payment 1');

    const panel = details(screen);
    const labels = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(labels).toEqual(['Date', 'Institution', 'Account', 'Amount', 'Description', 'Bank Status', 'Counterparty']);
    await expect.element(panel.getByRole('button', { name: 'New record' })).toBeVisible();
    await expect.element(panel.getByRole('region', { name: 'Linked Records' })).toBeVisible();
    await expect.element(panel.getByText('Related Records')).not.toBeInTheDocument();
    await expect.element(panel.getByRole('region', { name: 'History' }).getByText('march.csv')).toBeVisible();
    expect(
      panel
        .getByRole('region')
        .elements()
        .map((section) => section.getAttribute('aria-label')),
    ).toEqual(['Linked Records', 'History']);
  });

  it('the details show the history on Pending, Approved, and Ignored', async () => {
    const { stubs } = backend([transaction(1), transaction(2), transaction(3, { ignored_at: 5 })], { 2: [45] });
    const screen = await render(page());
    const history = () => details(screen).getByRole('region', { name: 'History' });

    await openRow(screen, 'Payment 1');
    await expect.element(history().getByText('march.csv')).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await screen.getByRole('tab', { name: /Approved/ }).click();
    await openRow(screen, 'Payment 2');
    await expect.element(history().getByText('Expense · Food')).toBeVisible();
    await expect.element(history().getByText('Created · Manual')).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await screen.getByRole('tab', { name: /Ignored/ }).click();
    await openRow(screen, 'Payment 3');
    await expect.element(history().getByText('Ignored · Manual')).toBeVisible();
    expect(stubs.transactionHistory.of.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining([1, 2, 3]));
  });

  it('the history loads again after a write of the page', async () => {
    const { stubs } = backend([transaction(1), transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    const history = details(screen).getByRole('region', { name: 'History' });
    await expect.element(history.getByText('march.csv')).toBeVisible();
    expect(history.getByText('Expense · Food').elements()).toHaveLength(0);
    const loads = stubs.transactionHistory.of.mock.calls.length;

    await saveExpense(screen, '40');

    await expect.element(history.getByText('Expense · Food')).toBeVisible();
    expect(stubs.transactionHistory.of.mock.calls.length).toBeGreaterThan(loads);
  });

  it('Reconciliation has no Bank Date and Bank Time columns, and the details list UTC Date Time for a transaction with a time', async () => {
    backend([
      transaction(1, { time: '00:30:00', date: '2025-03-11', utc_datetime: '2025-03-10T23:30:00Z' }),
      transaction(2),
    ]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await screen.getByRole('button', { name: 'Default columns' }).click();
    const items = browser
      .getByRole('menuitemcheckbox')
      .elements()
      .map((item) => item.textContent);
    expect(items).toContain('Time');
    expect(items).not.toContain('Bank Date');
    expect(items).not.toContain('Bank Time');
    await userEvent.keyboard('{Escape}');

    const labels = () => [...details(screen).element().querySelectorAll('dt')].map((dt) => dt.textContent);
    await openRow(screen, 'Payment 1');
    expect(labels()).toEqual(expect.arrayContaining(['Time', 'UTC Date Time']));
    await userEvent.keyboard('{Escape}');
    await openRow(screen, 'Payment 2');
    expect(labels()).not.toContain('UTC Date Time');
  });

  it('New record opens the Add dialog of the table with the defaults, with account, date, and currency disabled under the notice of locked fields', async () => {
    backend([transaction(1)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const dialog = await addExpense(screen);

    await expect.element(dialog.getByText('Account, Date, and Currency follow the transaction.')).toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('45');
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue('2025-03-10');
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Account *' })).toBeDisabled();
  });

  it('the Add dialog of a tax has the field Base', async () => {
    const { stubs } = backend([transaction(1)]);
    installFakeApi({
      ...stubs,
      taxes: { options: () => Promise.resolve([]), originalCurrencies: () => Promise.resolve(['EUR']) },
      countries: { list: () => Promise.resolve({ items: [], total: 0, totalPages: 1, page: 1, size: 0 }) },
    } as never);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'New record' }).click();
    await browser.getByRole('menuitem', { name: 'Tax' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Tax' });

    await expect.element(dialog.getByRole('combobox', { name: 'Base' })).toHaveTextContent('Unknown');
  });

  it('a record that leaves the transaction pending keeps its details open with the new remainder', async () => {
    backend([transaction(1), transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await saveExpense(screen, '40');

    await expect.element(details(screen).getByText('-5.00 EUR left')).toBeVisible();
    await expect.element(details(screen).getByText('Payment 1')).toBeVisible();
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();
  });

  it('a record that approves the transaction opens the first row left and shows Transaction approved', async () => {
    backend([transaction(1), transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await saveExpense(screen, '45');

    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Approved (1)' })).toBeVisible();
  });

  it('Open of the toast shows the tab the transaction went to, with its details', async () => {
    // With Offer a rule after New record on, the toast offers Make a rule instead.
    localStorage.setItem('offer-rule-after-new-record', 'off');
    onTestFinished(() => localStorage.removeItem('offer-rule-after-new-record'));
    backend([transaction(1), transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await saveExpense(screen, '45');

    await screen.getByRole('status').getByRole('button', { name: 'Open' }).click();

    await expect.element(screen.getByRole('tab', { name: /Approved/ })).toHaveAttribute('aria-selected', 'true');
    await expect.element(details(screen).getByText('Payment 1')).toBeVisible();
    await expect.element(details(screen).getByText('Approved')).toBeVisible();
  });

  it('Ignore and Restore move the transaction, each with its toast', async () => {
    backend([transaction(1), transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Ignore' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction ignored')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Ignored (1)' })).toBeVisible();

    await screen.getByRole('status').getByRole('button', { name: 'Open' }).click();
    await expect.element(details(screen).getByText('Payment 1')).toBeVisible();
    await details(screen).getByRole('button', { name: 'Restore' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction restored')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
  });

  it('Edit of a linked record opens its dialog with the three locked fields disabled, and the amount enabled', async () => {
    backend([transaction(1)], { 1: [45] });
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (1)' }).click();
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Edit Expense Food' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await expect
      .element(dialog.getByText('Account, Date, and Currency follow the linked transaction.', { exact: true }))
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Account *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toBeEnabled();
  });

  it('Linked Records has Split for an expense, an income, and a tax, and none for a linked refund and for other tables', async () => {
    const { stubs } = backend([transaction(1, { original_amount: 100 })]);
    const record = (table: LinkedRecord['table'], id: number, label: string, splittable: boolean): LinkedRecord => ({
      table,
      id,
      original_amount: 20,
      adds: 20,
      description: null,
      label,
      created_at: 0,
      updated_at: null,
      splittable,
    });
    stubs.transactionLinks.records = () =>
      Promise.resolve({
        ok: true as const,
        data: {
          status: 'approved' as const,
          amount: 100,
          currency: 'EUR',
          linked: 100,
          remainder: 0,
          records: [
            record('expenses', 1, 'Food', true),
            record('incomes', 2, 'Salary', true),
            record('taxes', 3, 'Social', true),
            record('expenses', 4, 'Returned', false),
            record('commissions', 5, 'Banking', false),
            record('dividends', 6, 'ACME', false),
          ],
        },
      });
    installFakeApi(stubs as never);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    for (const name of ['Split Expense Food', 'Split Income Salary', 'Split Tax Social'])
      await expect.element(details(screen).getByRole('button', { name })).toBeVisible();
    for (const name of ['Split Expense Returned', 'Split Commission Banking', 'Split Dividend ACME'])
      await expect.element(details(screen).getByRole('button', { name })).not.toBeInTheDocument();
    await expect.element(details(screen).getByRole('button', { name: 'Edit Commission Banking' })).toBeVisible();
  });

  it('Split opens the dialog of the table titled Split Expense with the values of the record, its description, the amount empty, and the locked fields disabled', async () => {
    const { stubs } = backend([transaction(1)], { 1: [45] });
    const list = stubs.expenses.list as (options: object) => Promise<{ items: object[] }>;
    stubs.expenses.list = (async (options: object) => {
      const answer = await list(options);
      return { ...answer, items: answer.items.map((item) => ({ ...item, description: 'Weekly' })) };
    }) as never;
    installFakeApi(stubs as never);
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (1)' }).click();
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Split Expense Food' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Split Expense' });
    await expect
      .element(dialog.getByText('Account, Date, and Currency follow the transaction.', { exact: true }))
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('');
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Food');
    await expect.element(dialog.getByRole('textbox', { name: 'Description' })).toHaveValue('Weekly');
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Account *' })).toBeDisabled();
    await expect.element(dialog.getByRole('button', { name: 'Split' })).toBeVisible();
  });

  it('Split sends the values of the part, keeps the details open with both records, and shows the refusal on the amount', async () => {
    const { stubs } = backend([transaction(1)], { 1: [45] });
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (1)' }).click();
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Split Expense Food' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Split Expense' });
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('45');
    await dialog.getByRole('button', { name: 'Split' }).click();
    await expect.element(dialog.getByText('Must be less than 45.00')).toBeVisible();

    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('15');
    await dialog.getByRole('button', { name: 'Split' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(stubs.transactionLinks.split).toHaveBeenLastCalledWith(
      'expenses',
      100,
      expect.objectContaining({ original_amount: 15, category_id: 1 }),
    );
    await expect.element(details(screen).getByText('30.00 EUR')).toBeVisible();
    await expect.element(details(screen).getByText('15.00 EUR')).toBeVisible();
    await expect.element(details(screen).getByText('Payment 1', { exact: true })).toBeVisible();
    expect(screen.getByRole('status').elements()).toHaveLength(0);
  });

  it('an Edit of a record that makes an approved transaction pending opens the first row left and says so', async () => {
    backend([transaction(1), transaction(2)], { 1: [45], 2: [45] });
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (2)' }).click();
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Edit Expense Food' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('40');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect
      .element(screen.getByRole('status').getByText('Record changed: transaction moved to Pending'))
      .toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Pending (1)' })).toBeVisible();
    await expect.element(details(screen).getByText('Payment 2', { exact: true })).toBeVisible();
  });

  it('an Edit of a record that makes a pending transaction approved opens the first row left and says so', async () => {
    backend([transaction(1), transaction(2)], { 1: [40] });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Edit Expense Food' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('45');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    await expect.element(details(screen).getByText('Payment 2', { exact: true })).toBeVisible();
  });

  it('an Edit of a record that leaves the status as it was keeps the details open with the new remainder', async () => {
    backend([transaction(1)], { 1: [10] });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(details(screen).getByText('-35.00 EUR left')).toBeVisible();

    await details(screen).getByRole('button', { name: 'Edit Expense Food' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Expense' });
    await dialog.getByRole('textbox', { name: 'Original Amount *' }).fill('20');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(details(screen).getByText('-25.00 EUR left')).toBeVisible();
    expect(screen.getByRole('status').elements()).toHaveLength(0);
  });

  it('Delete of a record of an approved transaction moves it to Pending with its toast', async () => {
    backend([transaction(1)], { 1: [45] });
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (1)' }).click();
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Delete Expense Food' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();

    await expect
      .element(screen.getByRole('status').getByText('Record deleted: transaction moved to Pending'))
      .toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Pending (1)' })).toBeVisible();
  });

  it('the counts load once, not again on a tab switch, a sort, or a page change, and again after a write', async () => {
    const many = Array.from({ length: 120 }, (_, i) => transaction(i + 1));
    const { stubs } = backend([...many, transaction(200, { ignored_at: 5 })]);
    const statusCounts = stubs.transactions.statusCounts as ReturnType<typeof vi.fn>;
    const screen = await render(page());
    await expect.element(screen.getByRole('tab', { name: 'Pending (120)' })).toBeVisible();
    const calls = statusCounts.mock.calls.length;

    await screen.getByRole('button', { name: 'Next page' }).click();
    await screen.getByRole('button', { name: 'Date' }).click();
    await screen.getByRole('tab', { name: 'Ignored (1)' }).click();
    await expect.element(table(screen).getByText('Payment 200')).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(statusCounts.mock.calls.length).toBe(calls);

    await openRow(screen, 'Payment 200');
    await details(screen).getByRole('button', { name: 'Restore' }).click();
    await expect.element(screen.getByRole('tab', { name: 'Pending (121)' })).toBeVisible();
    expect(statusCounts.mock.calls.length).toBe(calls + 1);
  });

  it('with the details open, Right and Left open the next and the previous page with the details of its first row', async () => {
    const { list } = backend(Array.from({ length: 120 }, (_, i) => transaction(i + 1)));
    const screen = await render(page());
    await openRow(screen, 'Payment 3');
    const size = list.mock.lastCall?.[0].size ?? 10;

    await userEvent.keyboard('{ArrowRight}');
    await expect.element(details(screen).getByText(`Payment ${size + 1}`, { exact: true })).toBeVisible();
    await expect.element(table(screen).getByText(`Payment ${size + 1}`, { exact: true })).toBeVisible();
    await userEvent.keyboard('{ArrowLeft}');
    await expect.element(details(screen).getByText('Payment 1', { exact: true })).toBeVisible();
    expect(list.mock.lastCall?.[0]).toMatchObject({ page: 1 });
  });

  it('moving to another transaction keeps the details whole on the one before until its Linked Records and its history load', async () => {
    const { stubs } = backend([transaction(1), transaction(2)], { 2: [5] });
    const records = stubs.transactionLinks.records;
    let answer: () => void = () => {};
    stubs.transactionLinks.records = (id: number) =>
      id === 2 ? new Promise((resolve) => (answer = () => resolve(records(id)))) : records(id);
    installFakeApi(stubs as never);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await userEvent.keyboard('{ArrowDown}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 1', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByText('Payment 2', { exact: true }).elements()).toHaveLength(0);

    answer();
    await expect.element(details(screen).getByText('Payment 2', { exact: true })).toBeVisible();
    await expect.element(details(screen).getByText('Food')).toBeVisible();

    // The history of the next one is waited for too.
    const of = stubs.transactionHistory.of.getMockImplementation() as (
      id: number,
    ) => Promise<TransactionHistoryEntry[]>;
    let answerHistory: () => void = () => {};
    stubs.transactionHistory.of.mockImplementation((id: number) =>
      id === 1 ? new Promise((resolve) => (answerHistory = () => void of(id).then(resolve))) : of(id),
    );
    await userEvent.keyboard('{ArrowUp}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 2', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByText('Expense · Food').elements()).toHaveLength(1);

    answerHistory();
    await expect.element(details(screen).getByText('Payment 1', { exact: true })).toBeVisible();
    expect(details(screen).getByText('Expense · Food').elements()).toHaveLength(0);
  });

  it('moving to another transaction keeps the Linked Records of the one before while another section of the next one loads', async () => {
    const { stubs } = backend([transaction(1), transaction(2)], { 2: [5] });
    const of = stubs.transactionHistory.of.getMockImplementation() as (
      id: number,
    ) => Promise<TransactionHistoryEntry[]>;
    let answerHistory: () => void = () => {};
    stubs.transactionHistory.of.mockImplementation((id: number) =>
      id === 2 ? new Promise((resolve) => (answerHistory = () => void of(id).then(resolve))) : of(id),
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await userEvent.keyboard('{ArrowDown}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 1', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByRole('button', { name: 'Edit Expense Food' }).elements()).toHaveLength(0);

    answerHistory();
    await expect.element(details(screen).getByText('Payment 2', { exact: true })).toBeVisible();
    await expect.element(details(screen).getByRole('button', { name: 'Edit Expense Food' })).toBeVisible();
  });

  it('moving back to the transaction shown before, while the next one still loads, keeps every section of it', async () => {
    const { stubs } = backend([transaction(1), transaction(2)], { 1: [10] });
    const records = stubs.transactionLinks.records;
    let answerRecords: () => void = () => {};
    stubs.transactionLinks.records = (id: number) =>
      id === 2 ? new Promise((resolve) => (answerRecords = () => resolve(records(id)))) : records(id);
    installFakeApi(stubs as never);
    const of = stubs.transactionHistory.of.getMockImplementation() as (
      id: number,
    ) => Promise<TransactionHistoryEntry[]>;
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(details(screen).getByRole('region', { name: 'History' })).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await new Promise((resolve) => setTimeout(resolve, 50));
    // The history of the transaction before is asked for again, and answers late.
    let answerHistory: () => void = () => {};
    stubs.transactionHistory.of.mockImplementation((id: number) =>
      id === 1 ? new Promise((resolve) => (answerHistory = () => void of(id).then(resolve))) : of(id),
    );
    await userEvent.keyboard('{ArrowUp}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 1', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByRole('region', { name: 'History' }).elements()).toHaveLength(1);
    expect(details(screen).getByRole('button', { name: 'Edit Expense Food' }).elements()).toHaveLength(1);

    answerHistory();
    answerRecords();
    await expect.element(details(screen).getByRole('region', { name: 'History' })).toBeVisible();
  });

  it('the page is shown once the counts of its tabs loaded, so no count appears after the table', async () => {
    const { stubs } = backend([transaction(1), transaction(2)]);
    const counts = stubs.transactions.statusCounts;
    let answer: () => void = () => {};
    stubs.transactions.statusCounts = vi.fn(
      () => new Promise((resolve) => (answer = () => resolve(counts()))),
    ) as never;
    installFakeApi(stubs as never);
    const shown = vi.fn();
    const screen = await render(<ReportShownContext value={shown}>{page()}</ReportShownContext>);
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(shown).not.toHaveBeenCalled();

    answer();

    await expect.poll(() => shown.mock.calls.length).toBeGreaterThan(0);
    await expect.element(screen.getByRole('tab', { name: 'Pending (2)' })).toBeVisible();
  });

  it('moving to another transaction keeps its values and the proposal of the one before until its proposal loads', async () => {
    const food = match();
    const fuel = match({ key: 'create|expenses|2', label: 'Expense · Fuel', record: { category_id: 2 } });
    const { proposals } = proposalsBackend([
      { row: transaction(1), matches: [food] },
      { row: transaction(2), matches: [fuel] },
    ]);
    const of = proposals.of.getMockImplementation() as NonNullable<
      ReturnType<typeof proposals.of.getMockImplementation>
    >;
    let answer: () => void = () => {};
    proposals.of.mockImplementation((id: number) =>
      id === 2
        ? new Promise<Awaited<ReturnType<typeof of>>>((resolve) => (answer = () => void of(id).then(resolve)))
        : of(id),
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(details(screen).getByText('Expense · Food')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 1', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByText('Expense · Food').elements()).toHaveLength(1);
    expect(details(screen).getByText('Payment 2', { exact: true }).elements()).toHaveLength(0);

    answer();
    await expect.element(details(screen).getByText('Payment 2', { exact: true })).toBeVisible();
    await expect.element(details(screen).getByText('Expense · Fuel')).toBeVisible();
    expect(details(screen).getByText('Expense · Food').elements()).toHaveLength(0);
  });

  it('Right keeps the details whole on the transaction before until the Linked Records of the first of the next page load', async () => {
    const { list, stubs } = backend(
      Array.from({ length: 120 }, (_, i) => transaction(i + 1)),
      { 3: [5] },
    );
    const records = stubs.transactionLinks.records;
    const asked: number[] = [];
    let answer: () => void = () => {};
    stubs.transactionLinks.records = (id: number) => {
      asked.push(id);
      return id === 3 ? records(id) : new Promise((resolve) => (answer = () => resolve(records(id))));
    };
    installFakeApi(stubs as never);
    const screen = await render(page());
    await openRow(screen, 'Payment 3');
    await expect.element(details(screen).getByText('Food')).toBeVisible();
    const size = list.mock.lastCall?.[0].size ?? 10;
    const seen: string[] = [];
    const observer = new MutationObserver(() => {
      const panel = document.querySelector('[aria-label="Transaction Details"]');
      seen.push(panel ? ((panel.textContent ?? '').match(/Payment \d+/)?.[0] ?? 'empty') : 'none');
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });

    await userEvent.keyboard('{ArrowRight}');
    await expect.poll(() => asked.includes(size + 1)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(details(screen).getByText('Payment 3', { exact: true }).elements()).toHaveLength(1);
    expect(details(screen).getByText('Food').elements()).toHaveLength(1);

    answer();
    await expect.element(details(screen).getByText(`Payment ${size + 1}`, { exact: true })).toBeVisible();
    observer.disconnect();
    // The panel never closed or showed the next transaction before its records.
    expect(seen.filter((text) => text !== 'Payment 3' && text !== `Payment ${size + 1}`)).toEqual([]);
  });

  it('the details close when the tab is left empty', async () => {
    backend([transaction(1)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'Ignore' }).click();

    await expect.element(screen.getByRole('status').getByText('Transaction ignored')).toBeVisible();
    await expect.element(details(screen)).not.toBeInTheDocument();
  });
});

describe('Reconciliation page and trades', () => {
  /** The items of New record of the open details. */
  const newRecordOffers = async (screen: Screen) => {
    await details(screen).getByRole('button', { name: 'New record' }).click();
    const items = browser
      .getByRole('menuitem')
      .elements()
      .map((item) => item.textContent);
    await userEvent.keyboard('{Escape}');
    return items;
  };

  it('New record offers Investment on an account of a broker, Crypto Investment on an account of an exchange, and neither on an account of a bank, and Debt and Debt Repayment on every account', async () => {
    await browser.viewport(1600, 900);
    const six = ['Expense', 'Income', 'Tax', 'Commission', 'Dividend', 'Transfer'];
    backend([
      transaction(1),
      transaction(2, { institution_kind: 'broker', institution_name: 'IBKR' }),
      transaction(3, { institution_kind: 'exchange', institution_name: 'Kraken' }),
    ]);
    const screen = await render(page());

    await openRow(screen, 'Payment 1');
    const debts = ['Debt', 'Debt Repayment'];
    expect(await newRecordOffers(screen)).toEqual([...six, ...debts]);
    await openRow(screen, 'Payment 2');
    expect(await newRecordOffers(screen)).toEqual([...six, 'Investment', ...debts]);
    await openRow(screen, 'Payment 3');
    expect(await newRecordOffers(screen)).toEqual([...six, 'Crypto Investment', ...debts]);
    await browser.viewport(414, 896);
  });

  /**
   * The backend with the transaction 1 of 1000.00 USD out on the account Gold of IBKR, and the others given, and what
   * trades need; a record made of a transaction is kept as the backend keeps an expense. `values` go over those of
   * the transaction 1.
   */
  const tradeBackend = (
    others: TransactionRow[] = [],
    linked: Record<number, number[]> = {},
    values: Partial<TransactionRow> = {},
  ) => {
    const { stubs } = backend(
      [
        transaction(1, {
          institution_kind: 'broker',
          institution_name: 'IBKR',
          account_name: 'Gold',
          original_amount: -1000,
          original_currency: 'USD',
          ...values,
        }),
        ...others,
      ],
      linked,
    );
    const api = {
      ...stubs,
      institutions: {
        choices: () =>
          Promise.resolve([
            {
              id: 1,
              code: 'IBKR',
              name: 'Interactive Brokers',
              kind: 'broker',
              created_at: 0,
              updated_at: 0,
              origin: 'manual',
            },
          ]),
      },
      stocks: { choices: () => Promise.resolve([]) },
      investments: {
        originalCurrencies: () => Promise.resolve(['USD']),
        options: () => Promise.resolve([]),
      },
      transactionLinks: {
        ...stubs.transactionLinks,
        defaults: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              date: '2025-03-10',
              original_currency: 'USD',
              broker_id: 1,
              operation: 'buy',
              original_amount: 1000,
              quantity: 7.3,
              stock: 'ACME',
            },
          }),
      },
    };
    installFakeApi(api as never);
    return api;
  };

  it('Investment opens the Add dialog with the defaults, with Date, Currency, Broker, and Operation disabled', async () => {
    tradeBackend();
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'New record' }).click();
    await browser.getByRole('menuitem', { name: 'Investment' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });

    await expect
      .element(dialog.getByText('Date, Currency, Broker, and Operation follow the transaction.'))
      .toBeVisible();
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toHaveValue('2025-03-10');
    await expect.element(dialog.getByRole('textbox', { name: 'Date *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Original Currency *' })).toBeDisabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toHaveTextContent('IBKR');
    await expect.element(dialog.getByRole('combobox', { name: 'Broker *' })).toBeDisabled();
    await expect
      .element(dialog.getByRole('group', { name: 'Operation' }).getByRole('radio', { name: 'Buy' }))
      .toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Quantity *' })).toHaveValue('7.3');
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toHaveValue('1000');
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toBeEnabled();
    await expect.element(dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' })).toHaveValue('ACME');
    // The focused stock opens no list; no stock has the ticker, so Save adds it.
    expect(browser.getByRole('listbox').elements()).toEqual([]);
    await expect.element(dialog.getByText('ACME is not in Stocks: Save adds it.')).toBeVisible();
  });

  it('Edit of a proposal of an investment opens its Add dialog with the stock and the quantity of the transaction', async () => {
    const proposal = { action: 'create', table: 'investments', label: 'Investment', level: 'sure' } as const;
    const api = tradeBackend([], {}, { proposal });
    const rules = [{ id: 7, name: 'Trades', lines: ['Description contains "PAYMENT"'] }];
    const matches = [{ ...proposal, key: 'create|investments', record: {}, rules }];
    const answer = { ok: true, data: { label: proposal.label, level: proposal.level, matches } };
    installFakeApi({ ...api, proposals: { of: () => Promise.resolve(answer) } } as never);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const card = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(card.getByText('Investment', { exact: true })).toBeVisible();
    await card.getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });
    await expect.element(dialog.getByRole('combobox', { name: 'Stock Ticker Symbol *' })).toHaveValue('ACME');
    await expect.element(dialog.getByRole('textbox', { name: 'Quantity *' })).toHaveValue('7.3');
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toHaveValue('1000');
  });

  it('an investment that approves the transaction opens the first row left and shows Transaction approved', async () => {
    const api = tradeBackend([transaction(2)]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await details(screen).getByRole('button', { name: 'New record' }).click();
    await browser.getByRole('menuitem', { name: 'Investment' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Investment' });
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toHaveValue('1000');

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(api.transactionLinks.create).toHaveBeenCalledWith(1, 'investments', {
      broker_id: 1,
      stock: 'ACME',
      operation: 'buy',
      quantity: 7.3,
      date: '2025-03-10',
      original_amount: 1000,
      original_currency: 'USD',
      description: null,
    });
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
  });

  it('Linked Records lists an investment with Edit and Delete, and it opens on Investments', async () => {
    await browser.viewport(1280, 800);
    const api = tradeBackend();
    const investment = {
      id: 7,
      date: '2025-03-10',
      broker_id: 1,
      stock_id: 1,
      stock: 'ACME',
      operation: 'buy',
      quantity: 7.3,
      original_amount: 1000,
      original_currency: 'USD',
      description: null,
      transaction_id: 1,
    };
    const list = vi.fn(() => Promise.resolve({ items: [investment], total: 1, totalPages: 1, page: 1, size: 100 }));
    installFakeApi({
      ...api,
      investments: { ...api.investments, list },
      transactionLinks: {
        ...api.transactionLinks,
        records: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              status: 'approved' as const,
              amount: -1000,
              currency: 'USD',
              linked: -1000,
              remainder: 0,
              records: [
                {
                  table: 'investments' as const,
                  id: 7,
                  original_amount: 1000,
                  adds: -1000,
                  description: null,
                  label: 'ACME',
                },
              ],
            },
          }),
      },
    } as never);
    const open = vi.fn();
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    await openRow(screen, 'Payment 1');

    const records = details(screen).getByRole('region', { name: 'Linked Records' });
    await expect.element(records.getByText('ACME')).toBeVisible();
    await expect.element(records.getByRole('button', { name: 'Delete Investment ACME' })).toBeVisible();
    await records.getByRole('button', { name: 'Edit Investment ACME' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Investment' });
    await expect
      .element(
        dialog.getByText('Date, Currency, Broker, and Operation follow the linked transaction.', { exact: true }),
      )
      .toBeVisible();
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ transaction_id: [1] }));
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await records.getByRole('button', { name: /ACME/ }).first().click();
    expect(open).toHaveBeenCalledWith({ page: 'data/investments', filters: { transaction_id: ['1'] }, details: 7 });
    await browser.viewport(414, 896);
  });
});

describe('Reconciliation page and the amounts toggle', () => {
  it('Amount and Currency show the amount converted to the header currency, or as entered', async () => {
    backend([transaction(1, { original_amount: -1000, original_currency: 'CZK', amount: -40, currency: 'EUR' })]);
    const view = (converted: boolean) => (
      <ReconciliationPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted }} onWrite={() => {}} />
    );
    const screen = await render(view(true));
    const row = table(screen).getByRole('row').nth(1);
    await expect.element(row.getByText('-40.00', { exact: true })).toBeVisible();
    expect(row.getByText('-1,000.00', { exact: true }).elements()).toEqual([]);
    expect(row.getByText('CZK', { exact: true }).elements()).toEqual([]);

    await screen.rerender(view(false));

    await expect.element(row.getByText('-1,000.00', { exact: true })).toBeVisible();
    expect(row.getByText('-40.00', { exact: true }).elements()).toEqual([]);
    await expect.element(row.getByText('CZK', { exact: true }).first()).toBeVisible();
  });
});

type Match = Proposal['matches'][number];

/** A match of a rule: by default Expense of Food, Sure, from the rule 5 `Groceries`. */
const match = (values: Partial<Match> = {}): Match => ({
  key: 'create|expenses|1',
  action: 'create',
  table: 'expenses',
  label: 'Expense · Food',
  level: 'sure',
  record: { category_id: 1 },
  rules: [{ id: 5, name: 'Groceries', lines: ['Description contains "PAYMENT"', 'Institution is one of "Monobank"'] }],
  ...values,
});

/** The match of Ignore of the rule 6 `Zero amount`. */
const ignoreMatch = match({
  key: 'ignore',
  action: 'ignore',
  table: null,
  label: 'Ignore',
  level: 'suggestion',
  record: {},
  rules: [{ id: 6, name: 'Zero amount', lines: ['Amount equals 0'] }],
});

/** The proposal of a row with these matches, as `transactions.list` gives it: several are a Choice or a Conflict. */
const proposalOf = (matches: Match[], choice = false): TransactionRow['proposal'] => {
  if (matches.length === 1) {
    const [{ action, table: resultTable, label, level }] = matches;
    return { action, table: resultTable, label, level: level === 'sure' ? 'sure' : 'suggestion' };
  }
  if (matches.length === 0) return { action: null, table: null, label: null, level: 'unmatched' };
  return {
    action: null,
    table: null,
    label: choice ? `${matches.length} options` : 'Several matches',
    level: choice ? 'choice' : 'conflict',
  };
};

/**
 * The backend of the page with the proposals of the transactions: `of` answers the matches of each, `approve` and
 * `batchApprove` are spies, and `shared` answers none. A row with `none` has no proposal, as a pending transaction with records.
 */
function proposalsBackend(
  rows: { row: TransactionRow; matches: Match[]; choice?: boolean; none?: boolean; bank?: Proposal['bank'] }[],
  approve = vi.fn(),
  linked: Record<number, number[]> = {},
) {
  const { stubs, list } = backend(
    rows.map(({ row, matches, choice, none }) => ({ ...row, proposal: none ? null : proposalOf(matches, choice) })),
    linked,
  );
  const byId = new Map(rows.map(({ row, matches, choice, bank }) => [row.id, { matches, choice, bank }]));
  const proposals = {
    of: vi.fn((id: number) => {
      const { matches = [], choice, bank } = byId.get(id) ?? {};
      const proposal = proposalOf(matches, choice);
      return Promise.resolve({
        ok: true as const,
        data: proposal && { label: proposal.label, level: proposal.level, matches, ...(bank && { bank }) },
      });
    }),
    approve,
    batchApprove: vi.fn(),
    shared: vi.fn<Api['proposals']['shared']>(() => Promise.resolve([])),
  };
  installFakeApi({ ...stubs, proposals } as never);
  return { stubs, list, proposals };
}

/** The headers of the table. */
const headers = (screen: Screen) =>
  [...table(screen).element().querySelectorAll('thead th')].map((cell) => cell.textContent).filter(Boolean);

/** A button of the one match in the section Proposal of the details. */
const proposalButton = (screen: Screen, name: string) =>
  details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name });

const approveButton = (screen: Screen) => proposalButton(screen, 'Approve');

/** Approve of the selection, the first on the page: that of a match is in the details after it. */
const selectionApprove = (screen: Screen) => screen.getByRole('button', { name: 'Approve' }).first();

/** The labels of the open menu. */
const menuLabels = () =>
  browser
    .getByRole('menu')
    .getByRole('menuitem')
    .elements()
    .map((item) => item.textContent);

/** Approves the selection with an item of the menu of Approve: the Sure proposals by default. */
async function approveSelection(screen: Screen, item = 'Sure proposals') {
  await selectionApprove(screen).click();
  await browser.getByRole('menuitem', { name: item, exact: true }).click();
}

/** Approves the Sure proposals of the selection by keyboard: the open details cover the selection bar of the test. */
async function approveSelectionByKeyboard(screen: Screen) {
  (selectionApprove(screen).element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(browser.getByRole('menuitem', { name: 'Sure proposals' })).toHaveFocus();
  await userEvent.keyboard('{Enter}');
}

/** Approve makes an expense of the whole amount, so the transaction leaves Pending. */
function approvesInBackend({ stubs, proposals }: ReturnType<typeof proposalsBackend>) {
  const create: Api['transactionLinks']['create'] = stubs.transactionLinks.create;
  proposals.approve.mockImplementation(async (id: number) => {
    await create(id, 'expenses', { original_amount: 45 });
    return { ok: true, data: { status: 'approved', approved: 1, approval_id: 7 } };
  });
  proposals.batchApprove.mockImplementation(async (ids: number[]) => {
    for (const id of ids) await create(id, 'expenses', { original_amount: 45 });
    return { ok: true, data: { approved: ids.length, ignored: 0, left: 0, failed: 0, approval_id: 7 } };
  });
}

/** An answer the test gives when it wants to. */
function held<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

describe('Reconciliation page: proposals', () => {
  it('the tab Pending has the columns Proposal and Level and the filters Proposal and Level, and the other tabs do not', async () => {
    const { list } = proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    expect(headers(screen).slice(-2)).toEqual(['Proposal', 'Level']);
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Proposal' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Ignore' }).click();
    await userEvent.keyboard('{Escape}');
    await screen.getByRole('group', { name: 'Level' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Conflict' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ proposal: ['ignore'], level: ['conflict'] });

    await screen.getByRole('tab', { name: /Approved/ }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['approved'] });
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('proposal');
    expect(headers(screen)).not.toContain('Proposal');
    expect(headers(screen)).not.toContain('Level');
    await expect.element(screen.getByRole('group', { name: 'Institutions' })).toBeVisible();
    await expect.element(screen.getByRole('group', { name: 'Proposal' })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('group', { name: 'Level' })).not.toBeInTheDocument();
  });

  it('Level shows Sure, Suggestion, Conflict for Several matches, Unmatched without matches, and nothing for a transaction with records', async () => {
    proposalsBackend([
      { row: transaction(1), matches: [match()] },
      { row: transaction(2), matches: [match({ level: 'suggestion' })] },
      { row: transaction(3), matches: [match(), ignoreMatch] },
      { row: transaction(4), matches: [] },
      { row: { ...transaction(5), records: 1 }, matches: [], none: true },
    ]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    const rows = [...table(screen).element().querySelectorAll('tbody tr')]
      .map((row) => row.textContent ?? '')
      .filter((text) => text.includes('Payment'));
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatch(/Expense · FoodSure$/);
    expect(rows[1]).toMatch(/Expense · FoodSuggestion$/);
    expect(rows[2]).toMatch(/Several matchesConflict$/);
    expect(rows[3]).toMatch(/Unmatched$/);
    expect(rows[3]).not.toContain('Expense');
    expect(rows[4]).not.toMatch(/Unmatched|Sure|Suggestion|Conflict|Choice/);
  });

  it('the details show the section Proposal under New record and Ignore: a card with the result, the level, the lines of the conditions, and the names of the rules', async () => {
    proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('heading', { name: 'Proposal', exact: true })).toBeVisible();
    const card = section.getByRole('listitem', { name: 'Expense · Food' });
    await expect.element(card.getByText('Sure')).toBeVisible();
    await expect.element(card.getByText('Description contains "PAYMENT"')).toBeVisible();
    await expect.element(card.getByText('Institution is one of "Monobank"')).toBeVisible();
    await expect.element(card.getByText('Groceries', { exact: true })).toBeVisible();
    const top = (element: Element) => element.getBoundingClientRect().top;
    const ignore = details(screen).getByRole('button', { name: 'Ignore', exact: true }).element();
    const linked = details(screen).getByRole('region', { name: 'Linked Records' }).element();
    expect(top(section.element())).toBeGreaterThan(top(ignore));
    expect(top(section.element())).toBeLessThan(top(linked));
  });

  it('the details of a transaction without a proposal have no section Proposal', async () => {
    const { proposals } = proposalsBackend([{ row: transaction(1), matches: [] }]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await expect.element(details(screen).getByRole('region', { name: 'Linked Records' })).toBeVisible();
    await expect.element(details(screen).getByRole('region', { name: 'Proposal' })).not.toBeInTheDocument();
    expect(proposals.of).not.toHaveBeenCalled();
  });

  it('Approve in the details approves the transaction and shows Transaction approved, and Approve of an Ignore shows Transaction ignored', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    proposalsBackend(
      [
        { row: transaction(1), matches: [match()] },
        { row: transaction(2), matches: [ignoreMatch] },
      ],
      approve,
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    expect(approve).toHaveBeenLastCalledWith(1);

    approve.mockImplementation(() =>
      Promise.resolve({ ok: true as const, data: { status: 'ignored', approved: 0, approval_id: 7 } }),
    );
    // The details open the first row left on the tab.
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction ignored')).toBeVisible();
    expect(approve).toHaveBeenLastCalledWith(2);
  });

  it('Edit opens the dialog of New record with the values of the match, and a match of Ignore has no Edit', async () => {
    proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Food');
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('45');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await screen.unmount();

    proposalsBackend([{ row: transaction(2), matches: [ignoreMatch] }]);
    const other = await render(page());
    await openRow(other, 'Payment 2');
    const section = details(other).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('button', { name: 'Approve' })).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('Several matches has the heading Proposal · Several matches and a card for each match, and Approve of one sends its match', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'ignored', approved: 0, approval_id: 7 } }),
    );
    proposalsBackend([{ row: transaction(1), matches: [match(), ignoreMatch] }], approve);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('heading', { name: 'Proposal · Several matches' })).toBeVisible();
    expect(section.getByRole('button', { name: 'Approve' }).elements()).toHaveLength(2);
    await section.getByRole('listitem', { name: 'Ignore' }).getByRole('button', { name: 'Approve' }).click();

    await expect.element(screen.getByRole('status').getByText('Transaction ignored')).toBeVisible();
    expect(approve).toHaveBeenCalledWith(1, 'ignore');
  });

  it('a Choice shows 3 options and the level Choice in the color of Suggestion, and the filter Level offers Choice', async () => {
    const options = [match(), match({ key: 'create|expenses|2', label: 'Expense · Home' }), ignoreMatch];
    const { list } = proposalsBackend([
      { row: transaction(1), matches: options, choice: true },
      { row: transaction(2), matches: [match({ level: 'suggestion' })] },
    ]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    const rows = [...table(screen).element().querySelectorAll('tbody tr')]
      .map((row) => row.textContent ?? '')
      .filter((text) => text.includes('Payment'));
    expect(rows[0]).toMatch(/3 optionsChoice$/);
    const badge = (name: string) => table(screen).getByText(name, { exact: true }).element().closest('span')?.className;
    expect(badge('Choice')).toBe(badge('Suggestion'));

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Level' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Choice' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ level: ['choice'] });
  });

  it('the details of a Choice have the heading Proposal · 3 options and a card per option in its order, and Approve sends the key of its match', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    const home = match({ key: 'create|expenses|2', label: 'Expense · Home', level: 'choice' });
    proposalsBackend(
      [{ row: transaction(1), matches: [ignoreMatch, match({ level: 'choice' }), home], choice: true }],
      approve,
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('heading', { name: 'Proposal · 3 options' })).toBeVisible();
    const cards = section
      .getByRole('listitem')
      .elements()
      .filter((item) => item.getAttribute('aria-label'));
    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
      'Ignore',
      'Expense · Food',
      'Expense · Home',
    ]);
    await section.getByRole('listitem', { name: 'Expense · Home' }).getByRole('button', { name: 'Approve' }).click();

    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    expect(approve).toHaveBeenCalledWith(1, 'create|expenses|2');
  });

  it('the details of a review show the two options without Edit, the line Current category, and New record and Ignore disabled', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    const vacation = match({
      key: 'create|expenses|2',
      label: 'Expense · Vacation',
      level: 'choice',
      review: 'result',
      rules: [{ id: 16, name: 'Built-in: Vacations', lines: [] }],
    });
    const current = match({ level: 'choice', review: 'current', rules: [] });
    const { stubs } = proposalsBackend(
      [{ row: transaction(1, { review: 'vacation' }), matches: [vacation, current], choice: true }],
      approve,
      { 1: [45] },
    );
    stubs.approvals.of.mockImplementation(() =>
      Promise.resolve({ approval_id: 3, approved_at: 1, source: 'auto', rules: ['Shops'], edited: false }),
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('heading', { name: 'Proposal · 2 options' })).toBeVisible();
    const first = section.getByRole('listitem', { name: 'Expense · Vacation' });
    await expect.element(first.getByText('Built-in: Vacations')).toBeVisible();
    await expect
      .element(section.getByRole('listitem', { name: 'Expense · Food' }).getByText('Current category'))
      .toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await expect.element(details(screen).getByRole('button', { name: 'New record' })).toBeDisabled();
    await expect.element(details(screen).getByRole('button', { name: 'Ignore' })).toBeDisabled();
    await expect.element(details(screen).getByRole('button', { name: 'Undo approval' })).toBeEnabled();

    await first.getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    expect(approve).toHaveBeenCalledWith(1, 'create|expenses|2');
  });

  it('the details of a review of the bank show Changed by the bank with the time and the fields, the options, and Keep as is without Edit, with New record and Ignore disabled', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    const transport = match({
      key: 'create|expenses|3',
      label: 'Expense · Transport',
      level: 'choice',
      record: { category_id: 3 },
      rules: [{ id: 8, name: 'UBER', lines: ['Description contains "UBER"'] }],
    });
    const keep = match({ key: 'keep|1', level: 'choice', review: 'current', record: {}, rules: [] });
    const at = Date.UTC(2026, 11, 20, 9, 12) / 1000;
    const bank = {
      at,
      changes: [
        { field: 'bank_description', before: 'SILPO', after: 'UBER' },
        { field: 'bank_status', before: null, after: 'Done' },
      ],
    };
    const { stubs } = proposalsBackend(
      [{ row: transaction(1, { review: 'bank' }), matches: [transport, keep], choice: true, bank }],
      approve,
      { 1: [45] },
    );
    stubs.approvals.of.mockImplementation(() =>
      Promise.resolve({ approval_id: 3, approved_at: 1, source: 'manual', rules: ['Shops'], edited: false }),
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    const reason = section.getByRole('group', { name: 'Changed by the bank' });
    await expect.element(reason.getByText(formatDateTime(at))).toBeVisible();
    await expect.element(reason.getByText('Description: SILPO => UBER')).toBeVisible();
    await expect.element(reason.getByText('Bank Status => Done')).toBeVisible();
    await expect.element(section.getByRole('heading', { name: 'Proposal · 2 options' })).toBeVisible();
    await expect
      .element(section.getByRole('listitem', { name: 'Expense · Transport' }).getByText('UBER'))
      .toBeVisible();
    await expect
      .element(section.getByRole('listitem', { name: 'Expense · Food' }).getByText('Keep as is'))
      .toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    await expect.element(details(screen).getByRole('button', { name: 'New record' })).toBeDisabled();
    await expect.element(details(screen).getByRole('button', { name: 'Ignore' })).toBeDisabled();

    await section
      .getByRole('listitem', { name: 'Expense · Transport' })
      .getByRole('button', { name: 'Approve' })
      .click();
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    expect(approve).toHaveBeenCalledWith(1, 'create|expenses|3');
  });

  it('the details of a transaction of several records changed by the bank show the reason and no Choice', async () => {
    const bank = { at: 1, changes: [{ field: 'original_amount', before: -50, after: -55 }] };
    proposalsBackend(
      [
        {
          row: transaction(1, { review: 'bank', records: 2, linked_amount: -50 }),
          matches: [],
          bank,
        },
      ],
      vi.fn(),
      { 1: [30, 20] },
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const section = details(screen).getByRole('region', { name: 'Proposal' });
    await expect.element(section.getByRole('group', { name: 'Changed by the bank' })).toBeVisible();
    await expect.element(section.getByText('Amount: -50.00 => -55.00')).toBeVisible();
    await expect.element(section.getByRole('heading', { name: /^Proposal/ })).not.toBeInTheDocument();
    await expect.element(details(screen).getByRole('button', { name: 'New record' })).toBeEnabled();
  });

  it('a double click on Approve approves the transaction once and opens no New record', async () => {
    // The first Approve answers only once the second click came; any later one is refused.
    let answer: (value: Awaited<ReturnType<Api['proposals']['approve']>>) => void = () => {};
    const approve = vi.fn<Api['proposals']['approve']>();
    approve
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      .mockResolvedValue({ ok: false, issues: [{ message: 'The transaction has no proposal' }] });
    proposalsBackend([{ row: transaction(1), matches: [match()] }], approve);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await approveButton(screen).dblClick();
    answer({ ok: true, data: { status: 'approved', approved: 1, approval_id: 7 } });

    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    expect(approve).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Add Expense' }).query()).toBeNull();
  });

  it('Approve of a transaction approved before does nothing while the panel waits for the next one', async () => {
    const { stubs, proposals } = proposalsBackend([
      { row: transaction(1), matches: [match()] },
      { row: transaction(2), matches: [match()] },
    ]);
    const create: Api['transactionLinks']['create'] = stubs.transactionLinks.create;
    proposals.approve
      .mockImplementationOnce(async (id: number) => {
        await create(id, 'expenses', { original_amount: 45 });
        return { ok: true, data: { status: 'approved', approved: 1, approval_id: 7 } };
      })
      .mockResolvedValue({ ok: false, issues: [{ message: 'The transaction has no proposal' }] });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    const button = approveButton(screen);
    await expect.element(button).toBeEnabled();
    // The rows load again without Payment 1, and the proposal of Payment 2 takes its time.
    const next = held<Awaited<ReturnType<typeof proposals.of>>>();
    const loadProposal = proposals.of.getMockImplementation() as typeof proposals.of;
    proposals.of.mockImplementation((id) => (id === 2 ? next.promise : loadProposal(id)));

    await button.click();
    await vi.waitFor(() => expect(proposals.of).toHaveBeenLastCalledWith(2), { interval: 5 });
    expect(details(screen).getByText('Payment 1').query()).not.toBeNull();
    const disabled = (button.element() as HTMLButtonElement).disabled;
    (button.element() as HTMLButtonElement).click();
    next.resolve(await loadProposal(2));

    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    expect(proposals.approve.mock.calls).toEqual([[1]]);
    expect(disabled).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Add Expense' }).query()).toBeNull();
    await expect.element(approveButton(screen)).toBeEnabled();
  });

  it('a load started before Approve does not let the same proposal be approved again', async () => {
    const { list, proposals } = proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const approval = held<Awaited<ReturnType<Api['proposals']['approve']>>>();
    proposals.approve
      .mockReturnValueOnce(approval.promise)
      .mockResolvedValue({ ok: false, issues: [{ message: 'The transaction has no proposal' }] });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    const button = approveButton(screen);
    await expect.element(button).toBeEnabled();
    const proposal = await proposals.of(1);
    const loadRows = list.getMockImplementation() as typeof list;

    // The rows are asked for before Approve, and answer while it runs.
    const rowsBefore = held<void>();
    list.mockImplementationOnce((request) => rowsBefore.promise.then(() => loadRows(request)));
    // The header is under the open details at this width.
    (table(screen).getByRole('button', { name: 'Date', exact: true }).element() as HTMLButtonElement).click();
    await button.click();
    const proposalBefore = held<typeof proposal>();
    proposals.of.mockClear();
    proposals.of.mockReturnValueOnce(proposalBefore.promise);
    rowsBefore.resolve();
    await expect.poll(() => proposals.of.mock.calls.length).toBe(1);
    (button.element() as HTMLButtonElement).click();

    // The proposal asked for while Approve ran answers after it, and the rows asked for after Approve are late.
    const rowsAfter = held<void>();
    list.mockImplementation((request) => rowsAfter.promise.then(() => loadRows(request)));
    approval.resolve({ ok: true, data: { status: 'approved', approved: 1, approval_id: 7 } });
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    proposalBefore.resolve(proposal);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect.element(button).toBeDisabled();
    (button.element() as HTMLButtonElement).click();

    expect(proposals.approve).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Add Expense' }).query()).toBeNull();
    rowsAfter.resolve();
  });

  it('Enter on Approve approves transactions with the same match in a row', async () => {
    const fake = proposalsBackend([1, 2, 3].map((id) => ({ row: transaction(id), matches: [match()] })));
    approvesInBackend(fake);
    const { proposals } = fake;
    // The proposal arrives after Linked Records, which the panel asks for before it.
    const loadProposal = proposals.of.getMockImplementation() as typeof proposals.of;
    proposals.of.mockImplementation(async (id) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return loadProposal(id);
    });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(approveButton(screen)).toBeEnabled();
    (approveButton(screen).element() as HTMLButtonElement).focus();

    await userEvent.keyboard('{Enter}');
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await expect.element(approveButton(screen)).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    await expect.element(details(screen).getByText('Payment 3')).toBeVisible();
    expect(proposals.approve.mock.calls).toEqual([[1], [2]]);
  });

  it.each<[string, (screen: Screen) => Promise<void>]>([
    ['Approve of the match', (screen) => approveButton(screen).click()],
    ['Ignore', (screen) => details(screen).getByRole('button', { name: 'Ignore', exact: true }).click()],
    ['a saved record', (screen) => saveExpense(screen, '45')],
    [
      'Approve of the selection',
      async (screen) => {
        await table(screen).getByRole('checkbox').nth(1).click();
        await approveSelectionByKeyboard(screen);
      },
    ],
  ])('after %s Approve and Edit of a match wait for the proposal of the next transaction', async (_name, write) => {
    const fake = proposalsBackend([1, 2].map((id) => ({ row: transaction(id), matches: [match()] })));
    approvesInBackend(fake);
    const { proposals } = fake;
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(approveButton(screen)).toBeEnabled();
    const next = held<void>();
    const loadProposal = proposals.of.getMockImplementation() as typeof proposals.of;
    proposals.of.mockImplementation((id) => (id === 2 ? next.promise.then(() => loadProposal(id)) : loadProposal(id)));
    const asked = vi.waitFor(() => expect(proposals.of).toHaveBeenLastCalledWith(2), { interval: 5, timeout: 5000 });

    await write(screen);
    await asked;
    expect(details(screen).getByText('Payment 1').query()).not.toBeNull();
    const disabled = ['Approve', 'Edit'].map(
      (name) => (proposalButton(screen, name).element() as HTMLButtonElement).disabled,
    );
    next.resolve();

    expect(disabled).toEqual([true, true]);
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await expect.element(approveButton(screen)).toBeEnabled();
    await expect.element(proposalButton(screen, 'Edit')).toBeEnabled();
  });

  it('Approve and Edit of a match are disabled while Ignore or Approve of a match runs, and back after it did nothing', async () => {
    const { stubs, proposals } = proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    await expect.element(approveButton(screen)).toBeEnabled();

    const ignored = held<{ ok: true; data: { ignored: number; skipped: number } }>();
    (stubs.transactions.ignore as ReturnType<typeof vi.fn>).mockReturnValueOnce(ignored.promise);
    await details(screen).getByRole('button', { name: 'Ignore', exact: true }).click();
    await expect.element(approveButton(screen)).toBeDisabled();
    await expect.element(proposalButton(screen, 'Edit')).toBeDisabled();
    ignored.resolve({ ok: true, data: { ignored: 0, skipped: 1 } });
    await expect.element(approveButton(screen)).toBeEnabled();

    const approval = held<{ ok: false; issues: { message: string }[] }>();
    proposals.approve.mockReturnValueOnce(approval.promise);
    await approveButton(screen).click();
    await expect.element(approveButton(screen)).toBeDisabled();
    await expect.element(proposalButton(screen, 'Edit')).toBeDisabled();
    approval.resolve({ ok: false, issues: [{ message: 'Account is closed' }] });
    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(approveButton(screen)).toBeEnabled();
    await expect.element(proposalButton(screen, 'Edit')).toBeEnabled();
  });

  it('Approve of the selection is disabled while its write runs, and the next selection can be approved', async () => {
    const { proposals } = proposalsBackend([1, 2].map((id) => ({ row: transaction(id), matches: [match()] })));
    const approval = held<Awaited<ReturnType<Api['proposals']['batchApprove']>>>();
    proposals.batchApprove
      .mockReturnValueOnce(approval.promise)
      .mockResolvedValue({ ok: true, data: { approved: 0, ignored: 0, left: 1, failed: 0, approval_id: 7 } });
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    await table(screen).getByRole('checkbox').nth(1).click();

    await approveSelection(screen);
    await expect.element(selectionApprove(screen)).toBeDisabled();
    approval.resolve({ ok: true, data: { approved: 1, ignored: 0, left: 0, failed: 0, approval_id: 7 } });

    await expect.element(screen.getByRole('status').getByText('1 approved.')).toBeVisible();
    expect(proposals.batchApprove).toHaveBeenCalledTimes(1);
    // The next selection can be approved.
    await table(screen).getByRole('checkbox').nth(1).click();
    await expect.element(selectionApprove(screen)).toBeEnabled();
  });

  it('a refused match can be approved again', async () => {
    const { proposals } = proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    proposals.approve.mockResolvedValue({ ok: false, issues: [{ message: 'Account is closed' }] });
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await approveButton(screen).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    await expect.element(dialog.getByText('Account is closed')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    await approveButton(screen).click();

    await expect.element(dialog.getByText('Account is closed')).toBeVisible();
    expect(proposals.approve).toHaveBeenCalledTimes(2);
  });

  it('a refusal of Approve opens the dialog of New record with the values of the match and the message', async () => {
    const approve = vi.fn(() => Promise.resolve({ ok: false as const, issues: [{ message: 'Account is closed' }] }));
    proposalsBackend([{ row: transaction(1), matches: [match()] }], approve);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Add Expense' });
    await expect.element(dialog.getByText('Account is closed')).toBeVisible();
    await expect.element(dialog.getByRole('combobox', { name: 'Category *' })).toHaveTextContent('Food');
  });

  it('Approve for the selection shows 12 approved, 3 ignored. 5 left for review., with 2 failed. when a table refused', async () => {
    const { proposals } = proposalsBackend([
      { row: transaction(1), matches: [match()] },
      { row: transaction(2), matches: [match()] },
    ]);
    proposals.batchApprove.mockImplementation(() =>
      Promise.resolve({ ok: true, data: { approved: 12, ignored: 3, left: 5, failed: 0, approval_id: 7 } }),
    );
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await table(screen).getByRole('checkbox').last().click();
    const approve = screen.getByRole('button', { name: 'Approve', exact: true });
    const ignore = screen.getByRole('button', { name: 'Ignore', exact: true });
    expect(approve.element().getBoundingClientRect().left).toBeLessThan(ignore.element().getBoundingClientRect().left);
    await approveSelection(screen);
    await expect
      .element(screen.getByRole('status').getByText('12 approved, 3 ignored. 5 left for review.', { exact: true }))
      .toBeVisible();
    expect(proposals.batchApprove).toHaveBeenCalledWith([2]);

    proposals.batchApprove.mockImplementation(() =>
      Promise.resolve({ ok: true, data: { approved: 12, ignored: 3, left: 5, failed: 2, approval_id: 7 } }),
    );
    await table(screen).getByRole('checkbox').last().click();
    await approveSelection(screen);
    await expect
      .element(screen.getByRole('status').getByText('12 approved, 3 ignored. 5 left for review. 2 failed.'))
      .toBeVisible();
  });
});

describe('Reconciliation page: Approve for a selection', () => {
  it('Approve for the selection opens a menu with Sure proposals and the shared ones, read when it opens and not when the selection changes', async () => {
    const { proposals } = proposalsBackend([1, 2, 3].map((id) => ({ row: transaction(id), matches: [match()] })));
    proposals.shared.mockResolvedValue([
      { key: 'food', label: 'Expense · Food' },
      { key: 'ignore', label: 'Ignore' },
    ]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    await table(screen).getByRole('checkbox').nth(1).click();
    await table(screen).getByRole('checkbox').nth(2).click();
    expect(proposals.shared).not.toHaveBeenCalled();

    await selectionApprove(screen).click();

    await expect.poll(menuLabels).toEqual(['Sure proposals', 'Expense · Food', 'Ignore']);
    expect(proposals.shared.mock.calls).toEqual([[[1, 2]]]);
    expect(proposals.batchApprove).not.toHaveBeenCalled();
  });

  it('a shared proposal sends the selection with its key, and the toast says 58 approved. 2 failed., with Undo', async () => {
    const { proposals } = proposalsBackend([1, 2].map((id) => ({ row: transaction(id), matches: [match()] })));
    proposals.shared.mockResolvedValue([{ key: 'food', label: 'Expense · Food' }]);
    proposals.batchApprove.mockResolvedValue({
      ok: true,
      data: { approved: 58, ignored: 0, left: 0, failed: 2, approval_id: 7 },
    });
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    await table(screen).getByRole('checkbox').last().click();

    await approveSelection(screen, 'Expense · Food');

    const toast = screen.getByRole('status');
    await expect.element(toast.getByText('58 approved. 2 failed.', { exact: true })).toBeVisible();
    await expect.element(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
    expect(proposals.batchApprove.mock.calls).toEqual([[[2], 'food']]);
  });

  it('the menu shows Sure proposals alone until the shared ones arrive, and those of an earlier selection never show', async () => {
    type Shared = Awaited<ReturnType<Api['proposals']['shared']>>;
    const { proposals } = proposalsBackend([1, 2, 3].map((id) => ({ row: transaction(id), matches: [match()] })));
    const [first, second, third] = [held<Shared>(), held<Shared>(), held<Shared>()];
    for (const { promise } of [first, second, third]) proposals.shared.mockReturnValueOnce(promise);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    const open = async () => {
      await selectionApprove(screen).click();
      await expect.poll(menuLabels).toEqual(['Sure proposals']);
    };
    const close = async () => {
      await userEvent.keyboard('{Escape}');
      await expect.element(browser.getByRole('menu')).not.toBeInTheDocument();
    };
    /** Long enough for an answer to show. */
    const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

    await table(screen).getByRole('checkbox').nth(1).click();
    await open();
    await close();
    await table(screen).getByRole('checkbox').nth(2).click();
    await open();
    expect(proposals.shared.mock.calls).toEqual([[[1]], [[1, 2]]]);

    // The answer of the first selection arrives while the menu of the second one is open.
    first.resolve([{ key: 'food', label: 'Expense · Food' }]);
    await settled();
    expect(menuLabels()).toEqual(['Sure proposals']);
    second.resolve([{ key: 'home', label: 'Expense · Home' }]);
    await expect.poll(menuLabels).toEqual(['Sure proposals', 'Expense · Home']);

    // The answer of the second selection stays away from the third one.
    await close();
    await table(screen).getByRole('checkbox').nth(1).click();
    await open();
    await settled();
    expect(menuLabels()).toEqual(['Sure proposals']);
    third.resolve([]);
    await settled();
    expect(menuLabels()).toEqual(['Sure proposals']);
  });

  it('the toast has Undo also when the selection was only ignored, and a toast of nothing moved has no Undo and loads nothing again', async () => {
    const { proposals, list } = proposalsBackend([
      { row: transaction(1), matches: [ignoreMatch] },
      { row: transaction(2), matches: [ignoreMatch] },
    ]);
    proposals.batchApprove.mockImplementation(() =>
      Promise.resolve({ ok: true, data: { approved: 0, ignored: 3, left: 0, failed: 0, approval_id: 7 } }),
    );
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await table(screen).getByRole('checkbox').last().click();
    await approveSelection(screen);
    await expect.element(screen.getByRole('status').getByRole('button', { name: 'Undo' })).toBeVisible();

    proposals.batchApprove.mockImplementation(() =>
      Promise.resolve({ ok: true, data: { approved: 0, ignored: 0, left: 2, failed: 0, approval_id: 7 } }),
    );
    await table(screen).getByRole('checkbox').last().click();
    const loads = list.mock.calls.length;
    await approveSelection(screen);
    await expect.element(screen.getByRole('status').getByText('2 left for review.')).toBeVisible();
    expect(screen.getByRole('status').getByRole('button', { name: 'Undo' }).query()).toBeNull();
    expect(list.mock.calls.length).toBe(loads);
  });

  it('the details stay on a transaction that is still on Pending after Approve of the selection', async () => {
    const { proposals, list } = proposalsBackend([
      { row: transaction(1), matches: [match({ level: 'suggestion' })] },
      { row: transaction(2), matches: [match()] },
    ]);
    proposals.batchApprove.mockImplementation(() =>
      Promise.resolve({ ok: true, data: { approved: 1, ignored: 0, left: 0, failed: 0, approval_id: 7 } }),
    );
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    await table(screen).getByRole('checkbox').last().click();
    await openRow(screen, 'Payment 1');
    const loads = list.mock.calls.length;

    await approveSelectionByKeyboard(screen);
    await expect.element(screen.getByRole('status').getByText('1 approved.')).toBeVisible();
    expect(proposals.batchApprove).toHaveBeenCalledWith([2]);
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(loads);
    await expect.element(table(screen).getByText('Payment 2')).toBeVisible();

    // The details of another transaction would show once its records loaded.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect.element(details(screen).getByText('Payment 1')).toBeVisible();
    expect(details(screen).getByText('Payment 2').query()).toBeNull();
  });
});

/** A match of Opposite side of transfer: the other side `+500.00 EUR` of Card of Privat on 4 Mar, pending. */
const targetMatch = match({
  key: 'builtin|1|9',
  label: 'Transfer to Privat Card',
  table: 'transfers',
  record: {},
  linked: 'transfer',
  target: {
    id: 9,
    date: '2026-03-04',
    original_amount: 500,
    original_currency: 'EUR',
    account_id: 2,
    account: 'Privat - Card',
    bank_description: 'From Monobank',
    status: 'pending',
    record: null,
  },
  rules: [{ id: 1, name: 'Built-in: Opposite side of transfer', lines: ['Same amount 1 day later'] }],
});

describe('Reconciliation page: matches with a target', () => {
  it('the filter Proposal offers Transfer and Refund', async () => {
    const { list } = proposalsBackend([{ row: transaction(1), matches: [targetMatch] }]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Proposal' }).getByRole('button').click();
    await expect.element(browser.getByRole('menuitemcheckbox', { name: 'Refund' })).toBeVisible();
    await browser.getByRole('menuitemcheckbox', { name: 'Transfer' }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Refund' }).click();
    await userEvent.keyboard('{Escape}');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ proposal: ['transfers', 'refunds'] });
  });

  it('the filter Proposal offers Investment and Crypto Investment', async () => {
    const { list } = proposalsBackend([{ row: transaction(1), matches: [match()] }]);
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Proposal' }).getByRole('button').click();
    await browser.getByRole('menuitemcheckbox', { name: 'Investment', exact: true }).click();
    await browser.getByRole('menuitemcheckbox', { name: 'Crypto Investment' }).click();
    await userEvent.keyboard('{Escape}');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ proposal: ['investments', 'crypto_investments'] });
  });

  it('a match with a target is a card with its result, level, reason, and the card of the other transaction, with Approve and no Edit', async () => {
    proposalsBackend([{ row: transaction(1), matches: [targetMatch] }]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    const card = details(screen)
      .getByRole('region', { name: 'Proposal' })
      .getByRole('listitem', { name: 'Transfer to Privat Card' });
    await expect.element(card.getByText('Sure')).toBeVisible();
    await expect.element(card.getByText('Same amount 1 day later')).toBeVisible();
    await expect.element(card.getByText('Built-in: Opposite side of transfer')).toBeVisible();
    await expect.element(card.getByText('Privat - Card')).toBeVisible();
    await expect.element(card.getByText('2026-03-04')).toBeVisible();
    await expect.element(card.getByText('500.00 EUR')).toBeVisible();
    await expect.element(card.getByText('From Monobank')).toBeVisible();
    await expect.element(card.getByRole('button', { name: 'Approve' })).toBeVisible();
    expect(card.getByRole('button', { name: 'Edit' }).elements()).toHaveLength(0);
  });

  it('the arrow of the target opens the other transaction', async () => {
    proposalsBackend([
      { row: transaction(1), matches: [targetMatch] },
      { row: transaction(9), matches: [] },
    ]);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen)
      .getByRole('button', { name: /^Open Privat - Card/ })
      .click();

    await expect.element(details(screen).getByText('Payment 9')).toBeVisible();
    expect(details(screen).getByText('Payment 1').elements()).toHaveLength(0);
  });

  it('Approve of a match with a target sends its key and shows Transaction approved, or the number the service answers: 2 transactions approved, 3 transactions approved', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 2, approval_id: 7 } }),
    );
    proposalsBackend(
      [
        { row: transaction(1), matches: [targetMatch] },
        { row: transaction(2), matches: [{ ...targetMatch, key: 'builtin|1|10' }] },
        { row: transaction(3), matches: [{ ...targetMatch, key: 'builtin|1|11' }] },
      ],
      approve,
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('2 transactions approved')).toBeVisible();
    expect(approve).toHaveBeenLastCalledWith(1, 'builtin|1|9');

    approve.mockImplementation(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 3, approval_id: 7 } }),
    );
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('3 transactions approved')).toBeVisible();

    approve.mockImplementation(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    await expect.element(details(screen).getByRole('region', { name: 'Proposal' })).toBeVisible();
    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
  });

  it('Approve the operation first is shown as the message of the service', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'Approve the operation first' }] }),
    );
    proposalsBackend(
      [{ row: transaction(1), matches: [{ ...targetMatch, linked: 'commission', table: 'commissions' }] }],
      approve,
    );
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();

    await expect.element(screen.getByRole('status').getByText('Approve the operation first')).toBeVisible();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Reconciliation page: undo of approvals', () => {
  /** The page on the tab Approved, with Payment 1 and Payment 2 approved. */
  async function approvedTab(setup: (stubs: ReturnType<typeof backend>['stubs']) => void = () => {}) {
    const { stubs, list } = backend([transaction(1), transaction(2)], { 1: [45], 2: [45] });
    setup(stubs);
    const screen = await render(page());
    await screen.getByRole('tab', { name: 'Approved (2)' }).click();
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();
    return { stubs, list, screen };
  }

  it('Approved offers Undo for the selection; the dialog names what is deleted, the linked transactions, and what stays, and Cancel sends nothing', async () => {
    const { stubs, screen } = await approvedTab(({ approvals }) =>
      approvals.undoCounts.mockResolvedValue(
        undoCounts({
          undone: 309,
          linked: 2,
          kept: 5,
          manual: 3,
          records: [
            { table: 'commissions', count: 2, currencies: [] },
            { table: 'expenses', count: 307, currencies: [] },
          ],
        }),
      ),
    );

    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();

    const dialog = screen.getByRole('dialog', { name: 'Undo 309 approvals?' });
    await expect.element(dialog.getByText('Deletes 2 commissions and 307 expenses.')).toBeVisible();
    await expect.element(dialog.getByText('Also undoes 2 linked transactions.')).toBeVisible();
    await expect.element(dialog.getByText('5 transactions with edited records stay.')).toBeVisible();
    await expect.element(dialog.getByText('3 transactions with records made by hand stay.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(stubs.approvals.undo).not.toHaveBeenCalled();
  });

  it('the question of Undo says how many expenses get their previous category back', async () => {
    const { screen, stubs } = await approvedTab();
    const ask = async (values: Partial<UndoApprovalCounts>, name: string) => {
      stubs.approvals.undoCounts.mockResolvedValue(undoCounts(values));
      await screen.getByRole('button', { name: 'Undo', exact: true }).click();
      return screen.getByRole('dialog', { name });
    };
    await table(screen).getByRole('checkbox').last().click();

    const several = await ask({ undone: 15, recategorized: 12 }, 'Undo 15 approvals?');
    await expect.element(several.getByText('12 expenses get their previous category back.')).toBeVisible();
    await expect.element(several.getByText('Deletes 1 expense.')).toBeVisible();
    await several.getByRole('button', { name: 'Cancel' }).click();

    const one = await ask({ recategorized: 1, records: [] }, 'Undo 1 approval?');
    await expect.element(one.getByText('1 expense gets its previous category back.')).toBeVisible();
    await expect.element(one.getByText('Deletes')).not.toBeInTheDocument();
    await one.getByRole('button', { name: 'Cancel' }).click();

    const none = await ask({}, 'Undo 1 approval?');
    await expect.element(none.getByText('Deletes 1 expense.')).toBeVisible();
    await expect.element(none.getByText('previous category')).not.toBeInTheDocument();
  });

  it('the question of Undo says how many records are made again', async () => {
    const { screen, stubs } = await approvedTab();
    const ask = async (values: Partial<UndoApprovalCounts>, name: string) => {
      stubs.approvals.undoCounts.mockResolvedValue(undoCounts(values));
      await screen.getByRole('button', { name: 'Undo', exact: true }).click();
      return screen.getByRole('dialog', { name });
    };
    await table(screen).getByRole('checkbox').last().click();

    const several = await ask({ undone: 4, replaced: 3 }, 'Undo 4 approvals?');
    await expect.element(several.getByText('Makes 3 replaced records again.')).toBeVisible();
    await several.getByRole('button', { name: 'Cancel' }).click();

    const one = await ask({ replaced: 1 }, 'Undo 1 approval?');
    await expect.element(one.getByText('Makes 1 replaced record again.')).toBeVisible();
    await one.getByRole('button', { name: 'Cancel' }).click();

    const none = await ask({}, 'Undo 1 approval?');
    await expect.element(none.getByText('Deletes 1 expense.')).toBeVisible();
    await expect.element(none.getByText('replaced')).not.toBeInTheDocument();
  });

  it('the details of an answer that keeps the category of an expense made by hand have no line of a rule', async () => {
    const { screen } = await approvedTab(({ approvals }) => {
      approvals.of.mockResolvedValue({ approval_id: 3, approved_at: 1, source: 'manual', rules: [], edited: false });
    });
    await openRow(screen, 'Payment 1');

    await expect.element(details(screen).getByRole('button', { name: 'Undo approval' })).toBeVisible();
    await expect.element(details(screen).getByText('Manual')).toBeVisible();
    await expect.element(details(screen).getByText(/^Rules?$/)).not.toBeInTheDocument();
  });

  it('Undo of the selection sends the selection, and the toast says 309 approvals undone. 5 left., with Open to Pending', async () => {
    const { stubs, screen } = await approvedTab(({ approvals }) => {
      const counts = undoCounts({ undone: 309, kept: 2, manual: 3 });
      approvals.undoCounts.mockResolvedValue(counts);
      approvals.undo.mockResolvedValue({ ok: true, data: { ...counts, status: 'pending' } });
    });

    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();

    const toast = screen.getByRole('status');
    await expect.element(toast.getByText('309 approvals undone. 5 left.')).toBeVisible();
    expect(stubs.approvals.undo).toHaveBeenCalledWith([1], { edited: false });
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await toast.getByRole('button', { name: 'Open' }).click();
    await expect.element(screen.getByRole('tab', { name: /Pending/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('Open after an undo that leaves the transaction approved shows Approved, for one transaction with its details', async () => {
    const { screen } = await approvedTab(({ approvals }) => {
      const counts = undoCounts({ recategorized: 1, records: [] });
      approvals.undoCounts.mockResolvedValue(counts);
      approvals.undo.mockResolvedValue({ ok: true, data: { ...counts, status: 'approved' } });
      approvals.of.mockResolvedValue({ approval_id: 3, approved_at: 1, source: 'manual', rules: [], edited: false });
    });
    const openOfToast = async () => {
      await screen.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();
      const toast = screen.getByRole('status');
      await expect.element(toast.getByText('Approval undone')).toBeVisible();
      await toast.getByRole('button', { name: 'Open' }).click();
      await expect.element(screen.getByRole('tab', { name: /Approved/ })).toHaveAttribute('aria-selected', 'true');
    };

    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();
    await openOfToast();

    await openRow(screen, 'Payment 1');
    await details(screen).getByRole('button', { name: 'Undo approval' }).click();
    await openOfToast();
    await expect.element(details(screen).getByText('Payment 1')).toBeVisible();
  });

  it('a selection with nothing to undo says so, and opens no dialog', async () => {
    const { screen } = await approvedTab(({ approvals }) =>
      approvals.undoCounts.mockResolvedValue(undoCounts({ undone: 0, manual: 1, records: [] })),
    );

    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();

    await expect.element(screen.getByRole('status').getByText('Nothing to undo. 1 left.')).toBeVisible();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
  });

  it('Undo of the selection is disabled while its counts load', async () => {
    const answer = held<UndoApprovalCounts>();
    const { stubs, screen } = await approvedTab(({ approvals }) =>
      approvals.undoCounts.mockReturnValue(answer.promise),
    );

    await table(screen).getByRole('checkbox').last().click();
    const undo = screen.getByRole('button', { name: 'Undo', exact: true });
    await undo.click();
    await expect.element(undo).toBeDisabled();

    answer.resolve(undoCounts());
    await expect.element(screen.getByRole('dialog', { name: 'Undo 1 approval?' })).toBeVisible();
    expect(stubs.approvals.undoCounts).toHaveBeenCalledTimes(1);
  });

  it('a refused undo keeps the dialog open with the reason', async () => {
    const { screen } = await approvedTab(({ approvals }) =>
      approvals.undo.mockResolvedValue({ ok: false, issues: [{ message: 'This expense stays' }] }),
    );

    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();

    await expect.element(screen.getByRole('dialog').getByText('This expense stays')).toBeVisible();
  });

  it('the details of an approved transaction show its time, source, and rules, and Undo approval asks, warns that the record was edited, and sends it with edited records', async () => {
    const { stubs, screen } = await approvedTab(({ approvals }) => {
      approvals.of.mockImplementation((id) =>
        Promise.resolve(
          id === 1
            ? { approval_id: 7, approved_at: 1741600000, source: 'auto', rules: ['Shops', 'Food'], edited: true }
            : null,
        ),
      );
      approvals.undoCounts.mockResolvedValue(undoCounts({ edited: 1 }));
    });
    await openRow(screen, 'Payment 1');

    await expect.element(details(screen).getByText('Shops, Food')).toBeVisible();
    await expect.element(details(screen).getByText(formatDateTime(1741600000))).toBeVisible();
    await expect.element(details(screen).getByText('Automatic')).toBeVisible();
    await expect.element(details(screen).getByText('Edited')).toBeVisible();
    await details(screen).getByRole('button', { name: 'Undo approval' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Undo approval?' });
    await expect.element(dialog.getByText('A record was edited after the approval. The edits are lost.')).toBeVisible();
    expect(stubs.approvals.undoCounts).toHaveBeenLastCalledWith([1], { edited: true });
    await dialog.getByRole('button', { name: 'Undo' }).click();

    await expect.element(screen.getByRole('status').getByText('Approval undone')).toBeVisible();
    expect(stubs.approvals.undo).toHaveBeenCalledWith([1], { edited: true });
  });

  it('the details of a transaction without an approval say Manual, and have no Undo approval', async () => {
    const { screen } = await approvedTab();
    await openRow(screen, 'Payment 1');

    await expect.element(details(screen).getByText('Manual')).toBeVisible();
    await expect.element(details(screen).getByText('Edited')).not.toBeInTheDocument();
    await expect.element(details(screen).getByRole('region', { name: 'Linked Records' })).toBeVisible();
    await expect.element(details(screen).getByRole('button', { name: 'Undo approval' })).not.toBeInTheDocument();
  });

  it('Approved and Ignored have the column Approval, with a pencil for an edited record, and Pending does not', async () => {
    backend(
      [
        { ...transaction(1), approval_source: 'auto', approval_edited: true },
        { ...transaction(2), approval_source: 'auto' },
        transaction(3),
      ],
      { 1: [45], 2: [45], 3: [45] },
    );
    const screen = await render(page());
    await expect.element(screen.getByRole('tab', { name: /Approved/ })).toBeVisible();
    await expect.element(table(screen).getByRole('columnheader', { name: 'Approval' })).not.toBeInTheDocument();

    await screen.getByRole('tab', { name: 'Approved (3)' }).click();

    const row = (name: string) => table(screen).getByRole('row', { name: new RegExp(name) });
    await expect.element(row('Payment 1').getByText('Automatic')).toBeVisible();
    await expect.element(row('Payment 1').getByRole('img', { name: 'Edited' })).toBeVisible();
    await expect.element(row('Payment 2').getByText('Automatic')).toBeVisible();
    await expect.element(row('Payment 2').getByRole('img', { name: 'Edited' })).not.toBeInTheDocument();
    await expect.element(row('Payment 3').getByText('Manual')).toBeVisible();
  });

  it('Approved and Ignored send the filters Approval, Approved From, Approved To, and Rule, keep them between the two tabs, and Pending does not', async () => {
    const { list, screen } = await approvedTab(({ approvals }) =>
      approvals.ruleChoices.mockResolvedValue([{ id: 5, name: 'Shops' }]),
    );
    await screen.getByRole('button', { name: 'Filters' }).click();

    await screen.getByRole('group', { name: 'Approval', exact: true }).getByText('Automatic').click();
    await screen.getByRole('textbox', { name: 'Approved From' }).fill('2027-03-10');
    await screen.getByRole('textbox', { name: 'Approved To' }).fill('2027-03');
    await screen.getByRole('group', { name: 'Rule' }).getByRole('combobox').click();
    await browser.getByRole('option', { name: 'Shops' }).click();
    await userEvent.keyboard('{Escape}');
    const sent = { approval_source: ['auto'], approval_date: { from: '2027-03-10' }, approval_rule_id: [5] };
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['approved'], ...sent });
    // A day that is not typed whole is not sent.
    expect(list.mock.lastCall?.[0]).toHaveProperty('approval_date', { from: '2027-03-10' });
    // Nor is a day no month has, while a whole one sent before it goes.
    await screen.getByRole('textbox', { name: 'Approved From' }).fill('2027-02-31');
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('approval_date');
    await screen.getByRole('textbox', { name: 'Approved From' }).fill('2027-03-10');
    await screen.getByRole('textbox', { name: 'Approved To' }).fill('2027-03-12');
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ approval_date: { from: '2027-03-10', to: '2027-03-12' } });

    await screen.getByRole('tab', { name: /Ignored/ }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['ignored'], approval_source: ['auto'] });

    await screen.getByRole('tab', { name: /Pending/ }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['pending'] });
    for (const key of Object.keys(sent)) expect(list.mock.lastCall?.[0]).not.toHaveProperty(key);
    await expect.element(screen.getByRole('group', { name: 'Approval', exact: true })).not.toBeInTheDocument();
  });

  it('Undo of the toast of Approve for a selection asks, names what is deleted and restored, and undoes that approval', async () => {
    const setup = proposalsBackend([
      { row: transaction(1), matches: [match()] },
      { row: transaction(2), matches: [match()] },
    ]);
    approvesInBackend(setup);
    const counts = undoCounts({
      undone: 360,
      restored: 53,
      records: [{ table: 'expenses', count: 307, currencies: [] }],
    });
    setup.stubs.approvals.undoCounts.mockResolvedValue(counts);
    setup.stubs.approvals.undo.mockResolvedValue({ ok: true, data: { ...counts, status: 'pending' } });
    const screen = await render(page());
    await expect.element(table(screen).getByText('Payment 1')).toBeVisible();

    await table(screen).getByRole('checkbox').last().click();
    await approveSelection(screen);
    const toast = screen.getByRole('status');
    await expect.element(toast.getByRole('button', { name: 'Open' })).not.toBeInTheDocument();
    await toast.getByRole('button', { name: 'Undo' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Undo 360 approvals?' });
    await expect.element(dialog.getByText('Deletes 307 expenses.')).toBeVisible();
    await expect.element(dialog.getByText('Restores 53 ignored transactions.')).toBeVisible();
    expect(setup.stubs.approvals.undoCounts).toHaveBeenCalledWith({ approval_id: [7] }, { edited: false });
    await dialog.getByRole('button', { name: 'Undo' }).click();

    await expect.element(toast.getByText('360 approvals undone')).toBeVisible();
    expect(setup.stubs.approvals.undo).toHaveBeenCalledWith({ approval_id: [7] }, { edited: false });
    await expect.element(screen.getByRole('tab', { name: /Pending/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('Undo of the toast of Approve in the details asks and undoes that approval, also of an Ignore', async () => {
    const setup = proposalsBackend([
      { row: transaction(1), matches: [match()] },
      { row: transaction(2), matches: [ignoreMatch] },
    ]);
    approvesInBackend(setup);
    const screen = await render(page());
    await openRow(screen, 'Payment 1');
    const approve = details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' });
    const toast = screen.getByRole('status');

    await approve.click();
    await expect.element(toast.getByText('Transaction approved')).toBeVisible();
    await toast.getByRole('button', { name: 'Undo' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Undo 1 approval?' });
    await dialog.getByRole('button', { name: 'Undo' }).click();
    await expect.element(toast.getByText('Approval undone')).toBeVisible();
    expect(setup.stubs.approvals.undo).toHaveBeenCalledWith({ approval_id: [7] }, { edited: false });

    setup.proposals.approve.mockResolvedValue({ ok: true, data: { status: 'ignored', approved: 0, approval_id: 8 } });
    await expect.element(details(screen).getByText('Payment 2')).toBeVisible();
    await approve.click();
    await expect.element(toast.getByText('Transaction ignored')).toBeVisible();
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect.element(dialog).toBeVisible();
    expect(setup.stubs.approvals.undoCounts).toHaveBeenLastCalledWith({ approval_id: [8] }, { edited: false });
  });

  it('a rule whose approvals were all undone leaves the filter Rule', async () => {
    const { stubs, list, screen } = await approvedTab(({ approvals }) =>
      approvals.ruleChoices.mockResolvedValue([{ id: 5, name: 'Shops' }]),
    );
    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Rule' }).getByRole('combobox').click();
    await browser.getByRole('option', { name: 'Shops' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ approval_rule_id: [5] });

    stubs.approvals.ruleChoices.mockResolvedValue([]);
    await table(screen).getByRole('checkbox').last().click();
    await screen.getByRole('button', { name: 'Undo', exact: true }).click();
    await screen.getByRole('dialog').getByRole('button', { name: 'Undo' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('approval_rule_id');
  });
});

describe('Reconciliation page: Make a rule', () => {
  // The table stays beside the details panel, so another row can be opened with the panel open.
  beforeEach(async () => {
    await browser.viewport(1600, 900);
  });
  afterEach(async () => {
    localStorage.removeItem('offer-rule-after-new-record');
    await browser.viewport(414, 896);
  });

  /** The stubs of the dialog of Make a rule over those of a backend. */
  const withRules = (stubs: ReturnType<typeof backend>['stubs']) =>
    installFakeApi({
      ...stubs,
      rules: {
        conditionFields: () => Promise.resolve([]),
        conditionDraft: () => Promise.resolve([]),
        similar: () => Promise.resolve([]),
      },
      incomeCategories: { choices: () => Promise.resolve([]) },
    } as never);
  const toastButton = (screen: Screen, name: string) => screen.getByRole('status').getByRole('button', { name });

  it('New record of the whole amount shows Make a rule in its toast while the setting is on, and none for a part, after Approve, after an edit, or with the setting off', async () => {
    const { stubs } = backend([transaction(1), transaction(2), transaction(3), transaction(4)], { 3: [40] });
    withRules(stubs);
    const screen = await render(page());

    await openRow(screen, 'Payment 1');
    await saveExpense(screen, '45');
    await toastButton(screen, 'Make a rule').click();
    const dialog = screen.getByRole('dialog', { name: 'Make a rule from Payment 1 · -45.00 EUR' });
    await expect.element(dialog.getByRole('checkbox', { name: "Don't offer this again" })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();

    await openRow(screen, 'Payment 2');
    await saveExpense(screen, '40');
    await expect.element(screen.getByRole('status')).not.toBeInTheDocument();

    await openRow(screen, 'Payment 3');
    await details(screen).getByRole('button', { name: 'Edit Expense Food' }).click();
    const edit = screen.getByRole('dialog', { name: 'Edit Expense' });
    await edit.getByRole('textbox', { name: 'Original Amount *' }).fill('45');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    await expect.element(toastButton(screen, 'Open')).toBeVisible();

    localStorage.setItem('offer-rule-after-new-record', 'off');
    await openRow(screen, 'Payment 4');
    await saveExpense(screen, '45');
    await expect.element(screen.getByRole('status').getByText('Transaction approved')).toBeVisible();
    await expect.element(toastButton(screen, 'Open')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Make a rule' }).elements()).toHaveLength(0);
  });

  it('Approve of a match shows no Make a rule in its toast', async () => {
    const approve = vi.fn<Api['proposals']['approve']>(() =>
      Promise.resolve({ ok: true as const, data: { status: 'approved', approved: 1, approval_id: 7 } }),
    );
    const { stubs } = proposalsBackend([{ row: transaction(1), matches: [match()] }], approve);
    void stubs;
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('region', { name: 'Proposal' }).getByRole('button', { name: 'Approve' }).click();
    await expect.element(toastButton(screen, 'Undo')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Make a rule' }).elements()).toHaveLength(0);
  });

  it('the details of an approved transaction with one record of its amount and of an ignored one have Make a rule, whatever the setting, and those of several records, of Pending, and with an open review have none', async () => {
    localStorage.setItem('offer-rule-after-new-record', 'off');
    const { stubs } = backend(
      [
        transaction(1),
        transaction(2),
        transaction(3, { ignored_at: 5 }),
        transaction(4, { ignored_at: 6, review: 'bank' }),
        transaction(5),
      ],
      { 1: [45], 2: [20, 25] },
    );
    withRules(stubs);
    const screen = await render(page());
    const makeRule = () => details(screen).getByRole('button', { name: 'Make a rule' });

    await openRow(screen, 'Payment 5');
    expect(makeRule().elements()).toHaveLength(0);

    await screen.getByRole('tab', { name: /Approved/ }).click();
    await openRow(screen, 'Payment 2');
    expect(makeRule().elements()).toHaveLength(0);
    await openRow(screen, 'Payment 1');
    await makeRule().click();
    const dialog = screen.getByRole('dialog', { name: 'Make a rule from Payment 1 · -45.00 EUR' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByRole('checkbox', { name: "Don't offer this again" }).elements()).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await screen.getByRole('tab', { name: /Ignored/ }).click();
    await openRow(screen, 'Payment 4');
    expect(makeRule().elements()).toHaveLength(0);
    await openRow(screen, 'Payment 3');
    await makeRule().click();
    await expect.element(screen.getByRole('dialog', { name: 'Make a rule from Payment 3 · -45.00 EUR' })).toBeVisible();
  });
});

describe('Reconciliation page: New record of a debt', () => {
  /** An open debt with an opening transaction, as Debt Repayment offers it. */
  const listed = (id: number, name: string, direction: 'lent' | 'borrowed', opened = true) => ({
    id,
    name,
    direction,
    currency: 'EUR',
    amount: 100,
    to_repay: 100,
    repaid: 0,
    progress: 0,
    start: '2025-03-01',
    deadline: null,
    status: 'open' as const,
    closed_on: null,
    difference: null,
    opening_transaction_id: opened ? 50 + id : null,
  });

  /** The page with `-45 EUR Payment 1`, whose debt would be Lent, and the debts Anna (Lent), Bank (Borrowed), and Oleh (Borrowed, added by hand). */
  const debtBackend = () => {
    const { stubs } = backend([transaction(1)]);
    const create = vi.fn<Api['transactionLinks']['create']>(() =>
      Promise.resolve({ ok: true as const, data: { id: 9 } }),
    );
    const debts = vi.fn<Api['debts']['list']>(() =>
      Promise.resolve({
        items: [listed(1, 'Anna', 'lent'), listed(2, 'Bank', 'borrowed'), listed(3, 'Oleh', 'borrowed', false)],
        total: 3,
        totalPages: 1,
        page: 1,
        size: 100,
      }),
    );
    installFakeApi({
      ...stubs,
      transactionLinks: {
        ...stubs.transactionLinks,
        defaults: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              date: '2025-03-10',
              original_currency: 'EUR',
              account_id: 1,
              original_amount: 45,
              direction: 'lent',
            },
          }),
        create,
      },
      debts: { list: debts },
    } as never);
    return { create, debts };
  };

  it('New record offers Debt, which opens a debt of the transaction with its name, direction, To repay, and Deadline', async () => {
    const { create } = debtBackend();
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'New record' }).click();
    await browser.getByRole('menuitem', { name: 'Debt', exact: true }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Debt' });
    await expect.element(dialog.getByRole('combobox', { name: 'Direction *' })).toHaveTextContent('Lent');
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Anna 2025-03');
    await dialog.getByRole('textbox', { name: 'To Repay' }).fill('50');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(1, 'debt_records', {
      kind: 'opening',
      name: 'Anna 2025-03',
      direction: 'lent',
      original_amount: 45,
      to_repay: 50,
      deadline: null,
    });
  });

  it('Debt Repayment offers the open debts with an opening that the sign of the transaction repays', async () => {
    const { create, debts } = debtBackend();
    const screen = await render(page());
    await openRow(screen, 'Payment 1');

    await details(screen).getByRole('button', { name: 'New record' }).click();
    await browser.getByRole('menuitem', { name: 'Debt Repayment' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Debt Repayment' });
    await dialog.getByRole('combobox', { name: 'Debt *' }).click();
    // Money out repays a Borrowed debt; one added by hand takes no repayment.
    expect(
      browser
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['Bank']);
    expect(debts.mock.calls[0]?.[0]).toMatchObject({ status: ['open', 'overdue'], no_opening: false });
    await browser.getByRole('option', { name: 'Bank' }).click();
    await expect.element(dialog.getByRole('textbox', { name: 'Original Amount *' })).toHaveValue('45');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(1, 'debt_records', { kind: 'repayment', debt_id: 2, original_amount: 45 });
  });
});
