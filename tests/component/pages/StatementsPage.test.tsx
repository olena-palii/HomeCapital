import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { StatementsPage } from '../../../src/pages/StatementsPage';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';
import { shown } from '../wait';

type StatementRow = Awaited<ReturnType<Api['statementImports']['list']>>['items'][number];
type StatementDetails = NonNullable<Awaited<ReturnType<Api['statementImports']['get']>>>;
type InstitutionChoice = Awaited<ReturnType<Api['institutions']['choices']>>[number];

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

const IMPORTED_2026_03_31_18_40_LOCAL = new Date(2026, 2, 31, 18, 40).getTime() / 1000;

const statement = (id: number, fields: Partial<StatementRow> = {}): StatementRow => ({
  id,
  created_at: IMPORTED_2026_03_31_18_40_LOCAL,
  updated_at: null,
  origin: 'imported',
  imported_at: IMPORTED_2026_03_31_18_40_LOCAL,
  file_name: 'march.csv',
  institution_id: 1,
  institution_name: 'Monobank',
  accounts: 1,
  one_account_id: 4,
  account: 'Monobank - Black •• 1234',
  period_from: '2026-03-01',
  period_to: '2026-03-31',
  created: 3,
  updated: 0,
  changed: 1,
  ...fields,
});

const institution = (id: number, name: string): InstitutionChoice => ({
  id,
  name,
  kind: 'bank',
  code: null,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
});

const detailsOfTwoAccounts = (row: StatementRow): StatementDetails => ({
  ...row,
  accounts: 2,
  account: null,
  statements: [
    {
      id: 11,
      account_id: 4,
      account: 'Monobank - Black •• 1234',
      period_from: '2026-03-01',
      period_to: '2026-03-31',
      locked: true,
      created: 2,
      updated: 0,
      changed: 1,
    },
    {
      id: 12,
      account_id: 5,
      account: 'Monobank - White •• 5678',
      period_from: '2026-03-05',
      period_to: '2026-03-31',
      locked: true,
      created: 1,
      updated: 0,
      changed: 0,
    },
  ],
});

const account = (id: number, name: string, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id,
  name,
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  label: `Monobank - ${name}`,
  created_at: 0,
  updated_at: null,
  origin: 'manual',
  ...fields,
});

const listOf = (items: StatementRow[]) =>
  vi.fn<Api['statementImports']['list']>(() =>
    Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }),
  );

const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    institutions: { choices: () => Promise.resolve([institution(1, 'Monobank'), institution(2, 'Wise')]) },
    accounts: {
      choices: () =>
        Promise.resolve([
          account(4, 'Black'),
          account(5, 'White'),
          account(6, 'Savings'),
          account(7, 'Old', { status: 'closed' }),
          account(8, 'Travel', { institution_id: 2, institution_name: 'Wise' }),
        ]),
    },
    statementImports: {
      list: listOf([statement(1)]),
      relations: () =>
        Promise.resolve([
          { table: 'transactions', operation: 'created', count: 3, currencies: [] },
          { table: 'transactions', operation: 'changed', count: 1, currencies: [] },
        ]),
      get: (id: number) => Promise.resolve(detailsOfTwoAccounts(statement(id))),
      ...stubs.statementImports,
    },
  });

const page = () => (
  <StatementsPage scope={{ year: 2026, currency: 'EUR', currencySymbol: '€', converted: true }} onWrite={() => {}} />
);

async function openDetailsOfMarchCsv(screen: Awaited<ReturnType<typeof render>>) {
  await screen.getByRole('table', { name: 'Statements' }).getByText('march.csv').click();
  return screen.getByRole('complementary', { name: 'Statement Details' });
}

describe('Statements page', () => {
  it('shows one row per import with its columns, and the counts as plain numbers', async () => {
    installApi({
      statementImports: {
        list: listOf([
          statement(1),
          statement(2, { file_name: 'all.csv', accounts: 3, account: null, one_account_id: null }),
        ]),
      },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Statements' });
    await expect.element(table.getByText('march.csv')).toBeVisible();

    const rows = table
      .getByRole('row')
      .elements()
      .slice(1)
      .map((row) => [...row.querySelectorAll('td')].slice(1, 10).map((cell) => cell.textContent));
    expect(rows).toEqual([
      [
        '2026-03-31 18:40',
        'march.csv',
        'Monobank',
        'Monobank - Black •• 1234',
        '2026-03-01',
        '2026-03-31',
        '3',
        '0',
        '1',
      ],
      ['2026-03-31 18:40', 'all.csv', 'Monobank', '3 accounts', '2026-03-01', '2026-03-31', '3', '0', '1'],
    ]);
    expect(table.getByRole('button', { name: '3' }).elements()).toHaveLength(0);
    expect(table.getByRole('link').elements()).toHaveLength(0);
  });

  it('the year of the header and the institution filter the list, and the search looks in file names', async () => {
    const list = listOf([statement(1)]);
    installApi({ statementImports: { list } });
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Statements' }).getByText('march.csv')).toBeVisible();
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: { from: '2026-01-01', to: '2026-12-31' }, institution_id: [] }),
    );

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('combobox', { name: 'Institutions' }).click();
    await browser.getByRole('option', { name: 'Wise' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [2] });

    await screen.getByRole('textbox', { name: 'Search' }).fill('april');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'april', institution_id: [2] });
  });

  it('the details show the accounts of the file, each with its period and counts', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetailsOfMarchCsv(screen);
    const accounts = panel.getByRole('region', { name: 'Accounts' });
    await expect.element(accounts.getByText('Monobank - White •• 5678')).toBeVisible();
    expect(
      accounts
        .getByRole('listitem')
        .elements()
        .map((item) => [...item.querySelectorAll('[data-part]')].map((part) => part.textContent)),
    ).toEqual([
      ['Monobank - Black •• 1234', '2026-03-01 - 2026-03-31', '2 created, 0 updated, 1 changed'],
      ['Monobank - White •• 5678', '2026-03-05 - 2026-03-31', '1 created, 0 updated, 0 changed'],
    ]);
  });

  it('the details open with the accounts of the statement', async () => {
    let answer: (loaded: StatementDetails) => void = () => {};
    installApi({
      statementImports: {
        get: () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      },
    });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Statements' }).getByText('march.csv').click();
    const panel = screen.getByRole('complementary', { name: 'Statement Details' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(panel.elements()).toHaveLength(0);

    answer(detailsOfTwoAccounts(statement(1)));
    await expect.element(panel).toBeVisible();
    expect(panel.getByRole('region', { name: 'Accounts' }).getByRole('listitem').elements()).toHaveLength(2);
  });

  it('the accounts of a statement stay until the accounts of the next one opened load', async () => {
    let answerApril: (details: StatementDetails) => void = () => {};
    installApi({
      statementImports: {
        list: listOf([statement(1), statement(2, { file_name: 'april.csv' })]),
        get: (id: number) =>
          id === 1
            ? Promise.resolve(detailsOfTwoAccounts(statement(1)))
            : new Promise((resolve) => {
                answerApril = resolve;
              }),
      },
    });
    const screen = await render(page());
    const panel = await openDetailsOfMarchCsv(screen);
    const accounts = panel.getByRole('region', { name: 'Accounts' });
    await expect.element(accounts.getByText('Monobank - White •• 5678')).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(accounts.getByText('Monobank - White •• 5678')).toBeVisible();
    const april = detailsOfTwoAccounts(statement(2));
    answerApril({ ...april, statements: [{ ...april.statements[0], account: 'Wise - EUR' }] });
    await expect.element(accounts.getByText('Wise - EUR')).toBeVisible();
    expect(accounts.getByText('Monobank - White •• 5678').elements()).toHaveLength(0);
  });

  it('the related records of a statement stay until those of the next one opened load', async () => {
    let answerApril: (relations: Awaited<ReturnType<Api['statementImports']['relations']>>) => void = () => {};
    installApi({
      statementImports: {
        list: listOf([statement(1), statement(2, { file_name: 'april.csv' })]),
        relations: (id: number) =>
          id === 1
            ? Promise.resolve([{ table: 'transactions', operation: 'created', count: 3, currencies: [] }])
            : new Promise((resolve) => {
                answerApril = resolve;
              }),
      },
    });
    const screen = await render(page());
    const panel = await openDetailsOfMarchCsv(screen);
    const related = panel.getByRole('region', { name: 'Related Records' });
    await expect.element(related.getByRole('button', { name: '3 transactions created' })).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(panel.getByText('april.csv').first()).toBeVisible();
    await expect.element(related.getByRole('button', { name: '3 transactions created' })).toBeVisible();
    answerApril([{ table: 'transactions', operation: 'created', count: 5, currencies: [] }]);
    await expect.element(related.getByRole('button', { name: '5 transactions created' })).toBeVisible();
  });

  it('Edit period and accounts and the related records of the statement before do nothing until those of the next one load', async () => {
    let answerAccounts: (loaded: StatementDetails) => void = () => {};
    let answerRelations: (relations: Awaited<ReturnType<Api['statementImports']['relations']>>) => void = () => {};
    installApi({
      statementImports: {
        list: listOf([statement(1), statement(2, { file_name: 'april.csv' })]),
        get: (id: number) =>
          id === 1
            ? Promise.resolve(detailsOfTwoAccounts(statement(1)))
            : new Promise((resolve) => {
                answerAccounts = resolve;
              }),
        relations: (id: number) =>
          id === 1
            ? Promise.resolve([{ table: 'transactions', operation: 'created', count: 3, currencies: [] }])
            : new Promise((resolve) => {
                answerRelations = resolve;
              }),
      },
    });
    const open = vi.fn();
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    const panel = await openDetailsOfMarchCsv(screen);
    await expect.element(panel.getByRole('button', { name: '3 transactions created' })).toBeVisible();

    await userEvent.keyboard('{ArrowDown}');
    await expect.element(panel.getByText('april.csv').first()).toBeVisible();
    await panel.getByRole('button', { name: 'Edit period and accounts' }).click();
    await panel.getByRole('button', { name: '3 transactions created' }).click();
    expect(screen.getByRole('dialog', { name: 'Edit Period and Accounts' }).elements()).toHaveLength(0);
    expect(open).not.toHaveBeenCalled();

    answerAccounts(detailsOfTwoAccounts(statement(2)));
    answerRelations([{ table: 'transactions', operation: 'created', count: 5, currencies: [] }]);
    await panel.getByRole('button', { name: '5 transactions created' }).click();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('a statement of a bank sync has no Edit period and accounts', async () => {
    const synced = statement(1, { origin: 'fetched' });
    installApi({
      statementImports: { list: listOf([synced]), get: () => Promise.resolve(detailsOfTwoAccounts(synced)) },
    });
    const screen = await render(page());
    const panel = await openDetailsOfMarchCsv(screen);
    await expect.element(panel.getByText('2 created, 0 updated, 1 changed')).toBeVisible();
    expect(panel.getByRole('button', { name: 'Edit period and accounts' }).elements()).toHaveLength(0);
  });

  async function openCoverage(updateCoverage = vi.fn<Api['statementImports']['updateCoverage']>()) {
    installApi({ statementImports: { updateCoverage } });
    const screen = await render(page());
    const panel = await openDetailsOfMarchCsv(screen);
    await panel.getByRole('button', { name: 'Edit period and accounts' }).click();
    return { dialog: screen.getByRole('dialog', { name: 'Edit Period and Accounts' }), updateCoverage };
  }

  const saved = { ok: true as const, data: detailsOfTwoAccounts(statement(1)) };

  it('Edit period and accounts ticks and locks the accounts with rows, and offers the others of the institution', async () => {
    const { dialog } = await openCoverage();
    const box = (name: RegExp) => dialog.getByRole('checkbox', { name });
    await expect.element(box(/Black/)).toBeChecked();
    await expect.element(box(/Black/)).toBeDisabled();
    await expect.element(box(/White/)).toBeDisabled();
    await expect.element(box(/Savings/)).not.toBeChecked();
    await expect.element(box(/Savings/)).toBeEnabled();
    await expect.element(box(/Old.*Closed/)).not.toBeChecked();
    expect(box(/Travel/).elements()).toHaveLength(0);
    expect(dialog.getByRole('textbox', { name: /Savings/ }).elements()).toHaveLength(0);
  });

  it('an added account starts with the period of the statement, and Save sends every ticked account', async () => {
    const { dialog, updateCoverage } = await openCoverage(
      vi.fn<Api['statementImports']['updateCoverage']>(() => Promise.resolve(saved)),
    );
    await dialog.getByRole('checkbox', { name: /Savings/ }).click();
    await expect
      .element(dialog.getByRole('textbox', { name: /^Statement From of .*Savings/ }))
      .toHaveValue('2026-03-01');
    await dialog.getByRole('textbox', { name: /^Statement To of .*Savings/ }).fill('2026-03-20');
    await dialog.getByRole('checkbox', { name: /Old/ }).click();
    await dialog.getByRole('checkbox', { name: /Old/ }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(updateCoverage.mock.calls).toEqual([
      [
        1,
        [
          { account_id: 4, period_from: '2026-03-01', period_to: '2026-03-31' },
          { account_id: 5, period_from: '2026-03-05', period_to: '2026-03-31' },
          { account_id: 6, period_from: '2026-03-01', period_to: '2026-03-20' },
        ],
      ],
    ]);
  });

  it('a rejected period stays in the dialog with its message by its account', async () => {
    const message = 'Period must include every transaction the statement created';
    const { dialog, updateCoverage } = await openCoverage(
      vi
        .fn<Api['statementImports']['updateCoverage']>()
        .mockResolvedValueOnce({ ok: false, issues: [{ field: 'accounts.4', message }] })
        .mockResolvedValueOnce(saved),
    );
    const from = dialog.getByRole('textbox', { name: /^Statement From of .*Black/ });
    await from.fill('2026-03-15');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog.getByRole('group', { name: /Black/ }).getByText(message)).toBeVisible();

    await from.fill('2026-02-15');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(updateCoverage.mock.calls.map(([, accounts]) => accounts[0].period_from)).toEqual([
      '2026-03-15',
      '2026-02-15',
    ]);
  });

  it('Related Records open Transactions with the import and the operation in its filters', async () => {
    installApi();
    const open = vi.fn();
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    const panel = await openDetailsOfMarchCsv(screen);
    await panel.getByRole('button', { name: '3 transactions created' }).click();
    await panel.getByRole('button', { name: '1 transaction changed' }).click();
    expect(open.mock.calls.map(([target]: unknown[]) => target)).toEqual([
      { page: 'data/transactions', filters: { statement_import_id: ['1'], operation: ['created'] } },
      { page: 'data/transactions', filters: { statement_import_id: ['1'], operation: ['changed'] } },
    ]);
  });

  it('Delete asks with the three counts and deletes on confirm', async () => {
    const batchDelete = vi.fn<Api['statementImports']['batchDelete']>(() =>
      Promise.resolve({
        ok: true,
        data: { deleted: 1, failed: 0, errors: [], created: 3, undone: 1, kept: 2, records: [] },
      }),
    );
    const undoCounts = vi.fn<Api['statementImports']['undoCounts']>(() =>
      Promise.resolve({ created: 3, undone: 1, kept: 2, records: [] }),
    );
    installApi({
      statementImports: {
        batchDelete,
        undoCounts,
        list: listOf([statement(1), statement(2, { file_name: 'april.csv' })]),
      },
    });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Statements' });
    await table.getByRole('checkbox', { name: 'Select row' }).first().click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect
      .element(dialog.getByText(/^3 transactions they created will be deleted/))
      .toHaveTextContent(
        '3 transactions they created will be deleted, 1 value they wrote will go back to what it was before, and 2 values written again later will stay.',
      );
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(undoCounts).toHaveBeenCalledWith([1]);
    expect(batchDelete).toHaveBeenCalledWith([1]);
  });

  it('deleting a statement import warns with the counts of the records it deletes', async () => {
    const undoCounts = vi.fn<Api['statementImports']['undoCounts']>(() =>
      Promise.resolve({
        created: 3,
        undone: 0,
        kept: 0,
        records: [
          { table: 'expenses', count: 3, currencies: [] },
          { table: 'taxes', count: 1, currencies: [] },
        ],
      }),
    );
    installApi({ statementImports: { undoCounts, list: listOf([statement(1)]) } });
    const screen = await render(page());
    await screen
      .getByRole('table', { name: 'Statements' })
      .getByRole('checkbox', { name: 'Select row' })
      .first()
      .click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();

    await expect
      .element(
        screen
          .getByRole('dialog', { name: 'Confirm Deletion' })
          .getByText('3 transactions they created will be deleted. Also deletes 3 expenses and 1 tax.'),
      )
      .toBeVisible();
  });

  it('a count of values that is 0 is left out of what the undo does', async () => {
    const undoCounts = vi.fn<Api['statementImports']['undoCounts']>(() =>
      Promise.resolve({ created: 3, undone: 0, kept: 2, records: [] }),
    );
    installApi({ statementImports: { undoCounts, list: listOf([statement(1)]) } });
    const screen = await render(page());
    await screen
      .getByRole('table', { name: 'Statements' })
      .getByRole('checkbox', { name: 'Select row' })
      .first()
      .click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();

    await expect
      .element(
        screen
          .getByRole('dialog', { name: 'Confirm Deletion' })
          .getByText('3 transactions they created will be deleted, and 2 values written again later will stay.'),
      )
      .toBeVisible();
  });

  it('Confirm Deletion opens once it knows what the undo does, with all of it at once', async () => {
    let answer!: () => void;
    const undoCounts = vi.fn<Api['statementImports']['undoCounts']>(
      () => new Promise((resolve) => (answer = () => resolve({ created: 3, undone: 1, kept: 0, records: [] }))),
    );
    installApi({ statementImports: { undoCounts, list: listOf([statement(1)]) } });
    const screen = await render(page());
    await screen
      .getByRole('table', { name: 'Statements' })
      .getByRole('checkbox', { name: 'Select row' })
      .first()
      .click();
    await screen.getByRole('button', { name: 'Delete' }).first().click();

    await expect.poll(() => undoCounts).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 100));
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect.element(dialog).not.toBeInTheDocument();
    answer();
    await expect
      .element(dialog.getByText(/^3 transactions they created will be deleted, and 1 value they wrote will go back/))
      .toBeVisible();
  });

  it('statements that wrote nothing are left out until Show Empty Statements is Yes', async () => {
    const list = listOf([statement(1)]);
    installApi({ statementImports: { list } });
    const screen = await render(page());
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ empty: false });

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Show Empty Statements' }).getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('empty');
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();
  });

  it('statements of bank syncs are left out until Show Bank Syncs is Yes', async () => {
    const list = listOf([statement(1)]);
    installApi({ statementImports: { list } });
    const screen = await render(page());
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ synced: false });

    await screen.getByRole('button', { name: 'Filters' }).click();
    await screen.getByRole('group', { name: 'Show Bank Syncs' }).getByRole('radio', { name: 'Yes' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('synced');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ empty: false });
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();
  });

  it('a filter set by a link is shown and is cleared by Clear filters', async () => {
    const list = listOf([]);
    installApi({ statementImports: { list } });
    const screen = await render(
      <PageLinksContext value={{ open: vi.fn(), filters: { account_id: ['4'] } }}>{page()}</PageLinksContext>,
    );
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [4] });
    await expect.element(screen.getByRole('button', { name: 'Filters, changed' })).toBeVisible();

    await (await shown(screen.getByRole('button', { name: 'Clear search and filters' }))).click();
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('account_id');
    await expect.element(screen.getByRole('button', { name: 'Filters', exact: true })).toBeVisible();
  });

  it('a filter of imports set by a link asks for those imports, and Clear filters drops it', async () => {
    const list = listOf([]);
    installApi({ statementImports: { list } });
    const screen = await render(
      <PageLinksContext value={{ open: vi.fn(), filters: { import_id: ['2', '5'] } }}>{page()}</PageLinksContext>,
    );
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ import_id: [2, 5] });
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('empty');

    await (await shown(screen.getByRole('button', { name: 'Clear search and filters' }))).click();
    await expect.poll(() => list.mock.lastCall?.[0]).not.toHaveProperty('import_id');
  });

  it('the page has no Add and no Import', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(screen.getByRole('table', { name: 'Statements' }).getByText('march.csv')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Export CSV' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add' }).elements()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Import CSV' }).elements()).toHaveLength(0);
  });
});
