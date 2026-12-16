import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { DebtRecordLine, DebtRow } from '@services';
import { DebtsPage } from '../../../src/pages/DebtsPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

/** A listed debt: Lent 500 EUR from 2026-03-01, nothing repaid, open, without an opening transaction. */
const debt = (id: number, name: string, values: Partial<DebtRow> = {}): DebtRow => ({
  id,
  name,
  direction: 'lent',
  currency: 'EUR',
  amount: 500,
  to_repay: 500,
  repaid: 0,
  progress: 0,
  start: '2026-03-01',
  deadline: null,
  status: 'open',
  closed_on: null,
  difference: null,
  opening_transaction_id: null,
  ...values,
});

const rows = [
  debt(1, 'Anna 2026-03', { repaid: 300, progress: 60, opening_transaction_id: 11, deadline: '2026-06-01' }),
  debt(2, 'Loan iPhone', {
    direction: 'borrowed',
    currency: 'UAH',
    amount: 40000,
    to_repay: 44000,
    repaid: 44000,
    progress: 100,
    status: 'closed',
    closed_on: '2026-03-10',
    difference: 4000,
    opening_transaction_id: 12,
  }),
  debt(3, 'Oleh', { status: 'overdue', deadline: '2026-03-10' }),
];

/** A `debts.list` that answers with these rows and records every request. */
const listStub = (items: DebtRow[] = rows) =>
  vi.fn<Api['debts']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

/** The currencies the Currency field offers. */
const currencies = {
  list: () => Promise.resolve({ items: [{ code: 'EUR', name: 'Euro' }], total: 1, totalPages: 1, page: 1, size: 1 }),
  defaultCodes: () => Promise.resolve(['EUR']),
} as unknown as Partial<Api['currencies']>;

const installApi = (methods: Partial<Api['debts']>, other: Parameters<typeof installFakeApi>[0] = {}) =>
  installFakeApi({ debts: { list: listStub(), ...methods }, currencies, ...other });

/** The texts of the cells of each row, without the cell of the checkbox that selects it. */
const cellsOf = (table: Element) =>
  [...table.querySelectorAll('tbody tr')]
    .map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent).filter((text) => text !== ''))
    .filter((cells) => cells.length > 0);

describe('Debts page', () => {
  it('lists the debts with the direction icon, the progress bar, the status, and the warning of no opening transaction', async () => {
    const list = listStub();
    installApi({ list });

    const screen = await render(<DebtsPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Debts');
    const table = screen.getByRole('table', { name: 'Debts' });
    await expect.element(table.getByText('Loan iPhone')).toBeVisible();
    const headers = table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
    expect(headers).toEqual([
      'Name',
      'Direction',
      'Ccy',
      'Amount',
      'To Repay',
      'Repaid',
      'Progress',
      'Start',
      'Deadline',
      'Status',
      'Closed On',
    ]);
    expect(cellsOf(table.element())).toEqual([
      ['Anna 2026-03', 'Lent', 'EUR', '500.00', '500.00', '300.00', '60.0%', '2026-03-01', '2026-06-01', 'Open'],
      [
        'Loan iPhone',
        'Borrowed',
        'UAH',
        '40,000.00',
        '44,000.00',
        '44,000.00',
        '100.0%',
        '2026-03-01',
        'Closed',
        '2026-03-10',
      ],
      ['Oleh', 'Lent', 'EUR', '500.00', '500.00', '0.00', '0.0%', '2026-03-01', '2026-03-10', 'Overdue'],
    ]);
    // Only the amount of the debt without an opening transaction has the warning.
    expect(table.getByRole('img', { name: 'No opening transaction' }).elements()).toHaveLength(1);
    expect(table.getByRole('progressbar', { name: 'Progress' }).elements()).toHaveLength(3);
    expect(list.mock.calls[0]?.[0]).toMatchObject({ sortBy: 'name', sortOrder: 'asc' });
  });

  it('the filters ask for a direction, a status, and the debts without an opening transaction', async () => {
    const list = listStub();
    installApi({ list });
    const screen = await render(<DebtsPage />);
    await screen.getByRole('button', { name: 'Filters' }).click();
    const filters = screen.getByRole('region', { name: 'Filters' });

    await filters.getByRole('button', { name: 'Borrowed' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ direction: ['borrowed'] });
    await filters.getByRole('button', { name: 'Overdue' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ status: ['overdue'] });
    await filters.getByRole('checkbox', { name: 'No opening transaction' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ no_opening: true });
  });

  it('Add sends the values of a debt, and an empty To Repay as the Amount', async () => {
    const create = vi.fn<Api['debts']['create']>(() => Promise.resolve({ ok: true as const, data: rows[2] }));
    installApi({ create });
    const screen = await render(<DebtsPage />);

    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Debt' });
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Ivan');
    await expect.element(dialog.getByRole('textbox', { name: 'Name *' })).toHaveAttribute('placeholder', 'Enter name');
    await expect.element(dialog.getByRole('textbox', { name: 'To Repay' })).toHaveAttribute('placeholder', '0.00');
    await dialog.getByRole('combobox', { name: 'Direction *' }).click();
    await page.getByRole('option', { name: 'Borrowed' }).click();
    await dialog.getByRole('textbox', { name: 'Amount *' }).fill('250');
    await dialog.getByRole('textbox', { name: 'Start *' }).fill('2026-03-02');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      name: 'Ivan',
      direction: 'borrowed',
      currency: 'EUR',
      amount: 250,
      to_repay: 250,
      start: '2026-03-02',
      deadline: null,
    });
  });

  it('Edit of a debt with an opening keeps Amount, Currency, and Start, which follow the transaction', async () => {
    await page.viewport(1280, 800);
    const update = vi.fn<Api['debts']['update']>(() => Promise.resolve({ ok: true as const, data: rows[0] }));
    installApi({ update, records: () => Promise.resolve([]) });
    const screen = await render(<DebtsPage />);

    await screen.getByRole('table', { name: 'Debts' }).getByText('Anna 2026-03').click();
    await screen.getByRole('complementary', { name: 'Debt Details' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Debt' });
    await expect.element(dialog.getByRole('textbox', { name: 'Amount *' })).toBeDisabled();
    await expect.element(dialog.getByRole('textbox', { name: 'Start *' })).toBeDisabled();
    await dialog.getByRole('textbox', { name: 'To Repay' }).fill('520');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(update).toHaveBeenCalledWith(1, expect.objectContaining({ name: 'Anna 2026-03', to_repay: 520 }));
    await page.viewport(414, 896);
  });

  it('Delete deletes the selected debts, and Export CSV saves them', async () => {
    const batchDelete = vi.fn<Api['debts']['batchDelete']>(() =>
      Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
    );
    const exportRows = vi.fn<Api['debts']['export']>(() =>
      Promise.resolve({ ok: true as const, data: [['name'], ['Oleh']] }),
    );
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/debts.csv' } }),
    );
    installApi({ batchDelete, export: exportRows }, { files: { saveCsv } });
    const screen = await render(<DebtsPage />);
    const table = screen.getByRole('table', { name: 'Debts' });
    await table.getByRole('checkbox', { name: 'Select row' }).nth(2).click();

    await screen.getByRole('button', { name: 'Delete' }).first().click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => batchDelete.mock.calls).toEqual([[[3]]]);

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    await expect.poll(() => saveCsv.mock.calls.length).toBe(1);
    expect(exportRows.mock.calls[0]?.[1]).toContain('repaid');
  });
});

describe('Debt Details', () => {
  const opening: DebtRecordLine = {
    id: 1,
    kind: 'opening',
    transaction_id: 11,
    date: '2026-03-01',
    description: 'Anna',
    original_amount: 500,
    original_currency: 'EUR',
    amount: 500,
    rate_match: 'exact',
  };
  const repayment: DebtRecordLine = {
    id: 2,
    kind: 'repayment',
    transaction_id: 13,
    date: '2026-03-05',
    description: 'From Anna',
    original_amount: 330,
    original_currency: 'USD',
    amount: 300,
    rate_match: 'exact',
  };

  it('shows the values, the sections Opening and Repayments, and opens the transaction of a line', async () => {
    await page.viewport(1280, 800);
    const records = vi.fn<Api['debts']['records']>(() => Promise.resolve([opening, repayment]));
    installApi({ records });
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <DebtsPage />
      </PageLinksContext>,
    );

    await screen.getByRole('table', { name: 'Debts' }).getByText('Anna 2026-03').click();
    const panel = screen.getByRole('complementary', { name: 'Debt Details' });
    const opened = panel.getByRole('region', { name: 'Opening' });
    await expect.element(opened.getByRole('button', { name: '2026-03-01 · Anna' })).toBeVisible();
    await expect.element(opened.getByText('-500.00 EUR')).toBeVisible();
    const repaid = panel.getByRole('region', { name: 'Repayments' });
    // Money out opened the lent debt, money in repaid it.
    await expect.element(repaid.getByText(/^\+330\.00 USD/)).toBeVisible();
    await expect.element(repaid.getByText('+300.00 EUR')).toBeVisible();
    // The progress bar is in the table; the details say the percent.
    expect(panel.getByRole('progressbar').elements()).toHaveLength(0);
    await expect.element(panel.getByText('60.0%')).toBeVisible();
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => dt.textContent);
    expect(terms).toEqual(expect.arrayContaining(['Direction', 'To Repay', 'Repaid', 'Progress', 'Deadline']));

    await repaid.getByRole('button', { name: '2026-03-05 · From Anna' }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/transactions', filters: {}, details: 13 });
    await page.viewport(414, 896);
  });

  it('Close Debt closes an open debt, Reopen Debt opens a closed one, and a closed one shows its difference', async () => {
    await page.viewport(1280, 800);
    const close = vi.fn<Api['debts']['close']>(() => Promise.resolve({ ok: true as const, data: rows[0] }));
    const reopen = vi.fn<Api['debts']['reopen']>(() => Promise.resolve({ ok: true as const, data: rows[1] }));
    installApi({ close, reopen, records: () => Promise.resolve([]) });
    const screen = await render(<DebtsPage />);
    const table = screen.getByRole('table', { name: 'Debts' });

    await table.getByText('Oleh').click();
    const panel = screen.getByRole('complementary', { name: 'Debt Details' });
    await expect.element(panel.getByText('No opening transaction')).toBeVisible();
    await panel.getByRole('button', { name: 'Close Debt' }).click();
    await screen.getByRole('dialog', { name: 'Close Debt' }).getByRole('button', { name: 'Close Debt' }).click();
    await expect.poll(() => close.mock.calls).toEqual([[3]]);

    await table.getByText('Loan iPhone').click();
    const closed = screen.getByRole('complementary', { name: 'Debt Details' });
    const terms = [...closed.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(terms).toEqual(expect.arrayContaining([['Cost', '4,000.00 UAH']]));
    await closed.getByRole('button', { name: 'Reopen Debt' }).click();
    await screen.getByRole('dialog', { name: 'Reopen Debt' }).getByRole('button', { name: 'Reopen Debt' }).click();
    await expect.poll(() => reopen.mock.calls).toEqual([[2]]);
    await page.viewport(414, 896);
  });

  it('a Borrowed debt closed for less than its Amount shows Forgiven', async () => {
    await page.viewport(1280, 800);
    const forgiven = debt(4, 'Bank', {
      direction: 'borrowed',
      amount: 1000,
      to_repay: 600,
      repaid: 600,
      progress: 100,
      status: 'closed',
      closed_on: '2026-03-12',
      difference: -400,
    });
    installApi({ list: listStub([forgiven]), records: () => Promise.resolve([]) });
    const screen = await render(<DebtsPage />);
    await screen.getByRole('table', { name: 'Debts' }).getByText('Bank').click();
    const panel = screen.getByRole('complementary', { name: 'Debt Details' });
    await expect.element(panel.getByText('Forgiven', { exact: true })).toBeVisible();
    const terms = [...panel.element().querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(terms).toEqual(expect.arrayContaining([['Forgiven', '400.00 EUR']]));
    await page.viewport(414, 896);
  });

  it('the panel changes all at once from one debt to another, and the warning keeps the height of its row', async () => {
    await page.viewport(1280, 800);
    // The records of each debt; those of the closed loan, in another currency than the debt, load late.
    const linesOf: Record<number, DebtRecordLine[]> = {
      1: [opening],
      2: [{ ...repayment, id: 3, original_currency: 'EUR', amount: 1000 }],
      3: [],
    };
    const records = vi.fn<Api['debts']['records']>(
      (id) => new Promise((resolve) => setTimeout(() => resolve(linesOf[id]), id === 2 ? 300 : 0)),
    );
    installApi({ records });
    const screen = await render(<DebtsPage />);
    const table = screen.getByRole('table', { name: 'Debts' });
    const panel = screen.getByRole('complementary', { name: 'Debt Details' });
    const tops = () =>
      [...panel.element().querySelectorAll('dt, section')].map((item) => item.getBoundingClientRect().top);

    await table.getByText('Anna 2026-03').click();
    await expect.element(panel.getByRole('region', { name: 'Opening' }).getByText('-500.00 EUR')).toBeVisible();
    const opened = tops();
    await table.getByText('Oleh').click();
    await expect
      .element(panel.getByRole('region', { name: 'Opening' }).getByText('No opening transaction'))
      .toBeVisible();
    // The warning before the amount of a debt added by hand moves no row below it.
    expect(tops().slice(0, 10)).toEqual(opened.slice(0, 10));

    await table.getByText('Anna 2026-03').click();
    await expect.element(panel.getByRole('region', { name: 'Opening' }).getByText('-500.00 EUR')).toBeVisible();
    await table.getByText('Loan iPhone').click();
    // While the records of the loan load, the panel shows the debt before as it was: its records in its currency.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.getByText(/UAH/).elements()).toHaveLength(0);
    await expect.element(panel.getByRole('region', { name: 'Opening' }).getByText('-500.00 EUR')).toBeVisible();
    await expect.element(panel.getByText(/1,000\.00 UAH/)).toBeVisible();
    await page.viewport(414, 896);
  });
});
