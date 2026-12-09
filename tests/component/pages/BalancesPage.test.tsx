import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import type { BalanceCheckDetails, BalanceCheckRow } from '@services';
import { BalancesPage } from '../../../src/pages/BalancesPage';
import type { BalancesPageProps } from '../../../src/pages/BalancesPage';
import { PageLinksContext } from '../../../src/pages/data/relations';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';

type AccountChoice = Awaited<ReturnType<Api['accounts']['choices']>>[number];

/** A row of Balance Check: by default Monobank Black in UAH, checked on December 20 with a difference. */
const row = (fields: Partial<BalanceCheckRow> = {}): BalanceCheckRow => ({
  account_id: 1,
  account_name: 'Black',
  account_number: null,
  iban: null,
  account_currency: null,
  account_status: 'active',
  institution_id: 1,
  institution_name: 'Monobank',
  institution_kind: 'bank',
  currency: 'UAH',
  balance: 47350,
  last_transaction: '2025-12-28',
  written: 47000,
  written_on: '2025-12-20',
  on_that_day: 47150,
  difference: 150,
  coverage: 'covered',
  ...fields,
});

/** A row without a written balance: the USD of Revolut Main. */
const unwritten = () =>
  row({
    account_id: 2,
    account_name: 'Main',
    institution_id: 2,
    institution_name: 'Revolut',
    currency: 'USD',
    balance: 310.4,
    last_transaction: null,
    written: null,
    written_on: null,
    on_that_day: null,
    difference: null,
    coverage: null,
  });

/** The details of the first row: covered stretches with a gap between them, and written balances. */
const detailsOf = (fields: Partial<BalanceCheckDetails> = {}): BalanceCheckDetails => ({
  coverage: 'partly',
  stretches: [
    { from: '2025-01-01', to: '2025-03-31', covered: true, imports: [{ id: 21, file_name: 'q1.csv' }] },
    { from: '2025-04-01', to: '2025-04-14', covered: false, imports: [] },
    {
      from: '2025-04-15',
      to: '2025-12-31',
      covered: true,
      imports: [
        { id: 24, file_name: 'spring.csv' },
        { id: 25, file_name: 'autumn.csv' },
      ],
    },
  ],
  written: [
    {
      id: 11,
      date: '2025-12-20',
      amount: 47000,
      description: 'Before holidays',
      on_that_day: 47150,
      difference: 150,
    },
    { id: 12, date: '2025-01-01', amount: 10000, description: 'Opening', on_that_day: 10000, difference: 0 },
  ],
  ...fields,
});

const listStub = (items: BalanceCheckRow[] = [row()], total = items.length) =>
  vi.fn<Api['balanceChecks']['list']>(() => Promise.resolve({ items, total }));

const detailsStub = (details: BalanceCheckDetails = detailsOf()) =>
  vi.fn<Api['balanceChecks']['details']>(() => Promise.resolve({ ok: true, data: details }));

const account = (
  id: number,
  institution: [number, string, AccountChoice['institution_kind']],
  name: string,
): AccountChoice => ({
  id,
  institution_id: institution[0],
  institution_name: institution[1],
  institution_kind: institution[2],
  name,
  label: `${institution[1]} - ${name}`,
  currency: null,
  account_number: null,
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
});

const accountChoices = () =>
  Promise.resolve([account(1, [1, 'Monobank', 'bank'], 'Black'), account(2, [2, 'Revolut', 'bank'], 'Main')]);

/** Sets `window.api` with two rows' accounts and these stubs. */
const installApi = ({ balanceChecks, ...stubs }: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    accounts: { choices: accountChoices, ...stubs.accounts },
    balanceChecks: {
      list: listStub([row(), unwritten()]),
      details: detailsStub(),
      ...balanceChecks,
    },
  });

const YEAR_2025 = { from: '2025-01-01', to: '2025-12-31' };

/** The page for 2025, unless told otherwise. */
const page = (props: Partial<BalancesPageProps> = {}) => (
  <BalancesPage
    scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted: false }}
    period={YEAR_2025}
    onWrite={() => {}}
    {...props}
  />
);

/** The page with all years selected. */
const allYears = () =>
  page({ scope: { year: 'all', currency: 'EUR', currencySymbol: '€', converted: false }, period: undefined });

type Screen = Awaited<ReturnType<typeof render>>;

const tableOf = (screen: Screen) => screen.getByRole('table', { name: 'Balance Check' });

/** The texts of the headers of the table. */
const headers = (screen: Screen) =>
  tableOf(screen)
    .getByRole('columnheader')
    .elements()
    .map((header) => header.textContent);

/** The cells of a row of the table by its text. */
const cells = (screen: Screen, hasText: string) =>
  [...tableOf(screen).getByRole('row').filter({ hasText }).element().querySelectorAll('td')].map(
    (cell) => cell.textContent,
  );

/** Opens the details of the row with this text. */
async function openDetails(screen: Screen, text = 'Monobank') {
  await tableOf(screen).getByText(text).click();
  const panel = screen.getByRole('complementary', { name: 'Balance Check Details' });
  await expect.element(panel.getByRole('region', { name: 'Coverage' })).toBeVisible();
  return panel;
}

/** The names and values of the values of the panel. */
const valuesOf = (panel: ReturnType<Screen['getByRole']>) =>
  [...panel.element().querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);

const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

describe('Balance Check table', () => {
  it('the table shows a row per account and currency with the columns of the check', async () => {
    installApi({
      balanceChecks: { list: listStub([row(), row({ currency: 'EUR', balance: 5, coverage: 'partly' })]) },
    });
    const screen = await render(page());

    await expect.element(tableOf(screen).getByText('Partly')).toBeVisible();
    // The columns of dates are hidden until they are ticked in Columns.
    expect(headers(screen)).toEqual([
      'Institution',
      'Account',
      'Ccy',
      'Balance',
      'Written',
      'On that day',
      'Difference',
      'Coverage',
    ]);
    expect(cells(screen, 'UAH').slice(2, 8)).toEqual([
      'UAH',
      '47,350.00',
      '47,000.00',
      '47,150.00',
      '+150.00',
      'Covered',
    ]);
    expect(cells(screen, 'EUR')[3]).toBe('5.00');
  });

  it('the columns of dates can be shown in Columns', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Last transaction' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Written on' }).click();
    await userEvent.keyboard('{Escape}');
    await expect
      .poll(() => headers(screen))
      .toEqual([
        'Institution',
        'Account',
        'Ccy',
        'Balance',
        'Last transaction',
        'Written',
        'Written on',
        'On that day',
        'Difference',
        'Coverage',
      ]);
    expect(cells(screen, 'UAH')[4]).toBe('2025-12-28');
  });

  it('the Institution column shows the kind icon and the name, and the Account column the name and the shown number', async () => {
    installApi({
      balanceChecks: {
        list: listStub([row({ account_name: 'White', account_number: '26201234', account_currency: 'UAH' })]),
      },
    });
    const screen = await render(page());

    const card = tableOf(screen).getByRole('row').filter({ hasText: 'White' });
    await expect.element(card.getByRole('img', { name: 'Bank' })).toBeVisible();
    expect(cells(screen, 'White').slice(0, 2)).toEqual(['Monobank', 'White UAH 26••••1234']);
  });

  it('Coverage shows Covered, Partly, or None, and is empty without coverage', async () => {
    installApi({
      balanceChecks: {
        list: listStub([
          row({ account_name: 'First', coverage: 'covered' }),
          row({ account_id: 2, account_name: 'Second', coverage: 'partly' }),
          row({ account_id: 3, account_name: 'Third', coverage: 'none' }),
          row({ account_id: 4, account_name: 'Fourth', coverage: null }),
        ]),
      },
    });
    const screen = await render(page());

    await expect.element(tableOf(screen).getByText('Fourth')).toBeVisible();
    expect(['First', 'Second', 'Third', 'Fourth'].map((name) => cells(screen, name)[7])).toEqual([
      'Covered',
      'Partly',
      'None',
      '',
    ]);
  });

  it('a row without a written balance shows Written, Written on, On that day, and Difference empty', async () => {
    installApi();
    const screen = await render(page());

    await expect.element(tableOf(screen).getByText('Revolut')).toBeVisible();
    expect(cells(screen, 'Revolut').slice(4, 7)).toEqual(['', '', '']);
  });

  it('a Difference other than 0.00 is marked as a warning and a positive one starts with +; 0.00 is not marked', async () => {
    installApi({
      balanceChecks: {
        list: listStub([
          row({ account_name: 'Over', difference: 150 }),
          row({ account_id: 2, account_name: 'Under', difference: -50 }),
          row({ account_id: 3, account_name: 'Even', difference: 0 }),
        ]),
      },
    });
    const screen = await render(page());

    await expect.element(tableOf(screen).getByText('Even')).toBeVisible();
    const marks = [...tableOf(screen).element().querySelectorAll('mark')].map((mark) => mark.textContent);
    expect(marks).toEqual(['+150.00', '-50.00']);
    expect(cells(screen, 'Even')[6]).toBe('0.00');
  });

  it('the page asks for the rows of the period of the selected year, and without a period for all years', async () => {
    const list = listStub();
    installApi({ balanceChecks: { list } });
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();
    expect(list.mock.calls.map(([options]) => options?.period)).toContainEqual(YEAR_2025);

    list.mockClear();
    await screen.rerender(allYears());
    await expect.poll(() => list.mock.calls.filter(([options]) => options?.page).length).toBeGreaterThan(0);
    expect(list.mock.lastCall?.[0]?.period).toBeUndefined();
  });

  it('a change of the year loads the rows again but not the lists of the account filters', async () => {
    const choices = vi.fn(accountChoices);
    const list = listStub();
    installApi({ accounts: { choices }, balanceChecks: { list } });
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();
    const loaded = choices.mock.calls.length;

    list.mockClear();
    await screen.rerender(
      page({
        scope: { year: 2024, currency: 'EUR', currencySymbol: '€', converted: false },
        period: { from: '2024-01-01', to: '2024-12-31' },
      }),
    );
    await expect.poll(() => list.mock.lastCall?.[0]?.period).toEqual({ from: '2024-01-01', to: '2024-12-31' });
    expect(choices.mock.calls.length).toBe(loaded);
    expect(list.mock.calls.filter(([options]) => options?.size === Number.MAX_SAFE_INTEGER)).toHaveLength(0);
  });

  it('the toolbar has no Add, no Import, and no Bulk Update, and the rows have no selection', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();

    for (const name of ['Add', 'Import CSV', 'Update', 'Delete'])
      expect(screen.getByRole('button', { name, exact: true }).query()).toBeNull();
    expect(tableOf(screen).getByRole('checkbox').query()).toBeNull();
  });

  it('a column header sorts the rows', async () => {
    const list = listStub();
    installApi({ balanceChecks: { list } });
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();

    await tableOf(screen).getByRole('button', { name: 'Balance' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'balance', sortOrder: 'asc' });
    await tableOf(screen).getByRole('button', { name: 'Account' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'account_name', sortOrder: 'asc' });
    await tableOf(screen).getByRole('button', { name: 'Institution' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sortBy: 'institution_name', sortOrder: 'asc' });
  });

  it('search asks for the rows with the text', async () => {
    const list = listStub();
    installApi({ balanceChecks: { list } });
    const screen = await render(page());

    await screen.getByRole('textbox', { name: 'Search' }).fill('mono');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'mono' });
  });

  it('a hidden column leaves the table', async () => {
    installApi();
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();

    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'On that day' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => headers(screen)).not.toContain('On that day');
  });

  it('Export saves what export gives', async () => {
    const table = [
      [
        'Institution',
        'Account Name',
        'Account Number',
        'Currency',
        'Balance',
        'Last transaction',
        'Written',
        'Written on',
        'On that day',
        'Difference',
        'Coverage',
      ],
      ['Monobank', 'Black', '', 'UAH', '47350.00', '2025-12-28', '', '', '', '', 'Covered'],
    ];
    const exported = vi.fn<Api['balanceChecks']['export']>(() => Promise.resolve(table));
    const saveCsv = vi.fn<Api['files']['saveCsv']>(() =>
      Promise.resolve({ ok: true as const, data: { saved: true as const, path: '/tmp/x.csv' } }),
    );
    installApi({ balanceChecks: { export: exported }, files: { saveCsv } });
    const screen = await render(page());
    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();

    await screen.getByRole('button', { name: 'Export CSV' }).click();
    // The columns of dates are hidden, so they are not saved.
    const shown = table.map((cells) => cells.filter((_, index) => ![5, 7].includes(index)));
    await expect.poll(() => saveCsv.mock.lastCall).toEqual([`balance-check-2025-${today()}.csv`, shown]);
    expect(exported.mock.lastCall?.[0]).toMatchObject({ period: YEAR_2025 });
  });
});

describe('Balance Check filters', () => {
  /** Opens the filter panel. */
  async function openFilters(screen: Screen) {
    await screen.getByRole('button', { name: 'Filters' }).click();
    return screen.getByRole('region', { name: 'Filters' });
  }

  const options = (screen: Screen) =>
    screen
      .getByRole('option')
      .elements()
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .slice(1);

  it('the filters are Institutions, Accounts, Status, Coverage, and With a difference', async () => {
    const list = listStub();
    installApi({ balanceChecks: { list } });
    const screen = await render(page());
    const panel = await openFilters(screen);

    for (const name of ['Institutions', 'Accounts', 'Status', 'Coverage'])
      await expect.element(panel.getByRole('group', { name })).toBeVisible();
    await panel.getByRole('group', { name: 'Status' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Closed' }).click();
    await userEvent.keyboard('{Escape}');
    await panel.getByRole('group', { name: 'Coverage' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Partly' }).click();
    await userEvent.keyboard('{Escape}');
    await panel.getByRole('switch', { name: 'With a difference' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ status: ['closed'], coverage: ['partly'], with_difference: true });
  });

  it('the Accounts filter offers the accounts of the chosen institutions, and a change of the institutions drops the accounts outside them', async () => {
    const list = listStub([row(), unwritten()]);
    installApi({ balanceChecks: { list } });
    const screen = await render(page());
    const panel = await openFilters(screen);

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Revolut - Main' })).toBeVisible();
    await screen.getByRole('option', { name: 'Revolut - Main' }).click();
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await userEvent.keyboard('{Escape}');
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Monobank' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [1], account_id: [1] });

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Monobank - Black' })).toBeVisible();
    expect(options(screen)).toEqual(['Monobank - Black']);
  });

  it('opened with the filter of an account, the page shows the rows of that account', async () => {
    const list = listStub();
    installApi({ balanceChecks: { list } });
    const screen = await render(page({ initialFilters: { account_id: ['1'] } }));

    await expect.element(tableOf(screen).getByText('Monobank')).toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'Filters' })).toBeVisible();
    const pageRequests = list.mock.calls.filter(([request]) => request?.page);
    expect(pageRequests.map(([request]) => request?.account_id)).toEqual(pageRequests.map(() => [1]));
  });
});

describe('Balance Check Details', () => {
  it('a row opens Balance Check Details with the coverage as its badge and the values of the row, and a second click closes it', async () => {
    const details = detailsStub();
    installApi({ balanceChecks: { details } });
    const screen = await render(page());

    const panel = await openDetails(screen);
    expect(details.mock.lastCall).toEqual([1, 'UAH', YEAR_2025]);
    const title = panel.getByRole('heading', { name: 'Balance Check Details' }).element();
    expect(title.parentElement?.textContent).toBe('Balance Check DetailsCovered');
    expect(valuesOf(panel)).toEqual([
      ['Institution', 'Monobank'],
      ['Account', 'Black'],
      ['Status', 'Active'],
      ['Currency', 'UAH'],
      ['Balance', '47,350.00'],
      ['Last Transaction', '2025-12-28'],
      ['Written', '47,000.00'],
      ['Written On', '2025-12-20'],
      ['On That Day', '47,150.00'],
      ['Difference', '+150.00'],
    ]);

    await tableOf(screen).getByText('Monobank').click();
    await expect.element(panel).not.toBeInTheDocument();
  });

  it('the details of a row without a written balance leave out Written, Written on, On that day, and Difference', async () => {
    installApi();
    const screen = await render(page());

    const panel = await openDetails(screen, 'Revolut');
    expect(valuesOf(panel).map(([name]) => name)).toEqual([
      'Institution',
      'Account',
      'Status',
      'Currency',
      'Balance',
      'Last Transaction',
    ]);
  });

  it('Coverage names the year in its heading, and no year with all years', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);
    await expect.element(panel.getByRole('heading', { name: 'Coverage 2025' })).toBeVisible();

    await screen.rerender(allYears());
    await expect.element(panel.getByRole('heading', { name: 'Coverage', exact: true })).toBeVisible();
  });

  it('Coverage shows a bar of the stretches, each telling its dates, its status, and its days', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);

    const bar = panel.getByRole('region', { name: 'Coverage' }).getByRole('img', { name: / · / });
    expect(bar.elements().map((stretch) => stretch.getAttribute('aria-label'))).toEqual([
      '1 Jan - 31 Mar · Covered (90 days)',
      '1 Apr - 14 Apr · Gap (14 days)',
      '15 Apr - 31 Dec · Covered (261 days)',
    ]);
    await bar.nth(1).hover();
    await expect.element(screen.getByRole('tooltip')).toHaveTextContent('1 Apr - 14 Apr · Gap (14 days)');
  });

  it('Coverage tells how many of the days checked are covered, and the number of gaps when there is one', async () => {
    installApi();
    const screen = await render(page());
    const coverage = (await openDetails(screen)).getByRole('region', { name: 'Coverage' });

    await expect.element(coverage.getByText('351 / 365 days covered')).toBeVisible();
    await expect.element(coverage.getByText('1 gap', { exact: true })).toBeVisible();
  });

  it('Coverage lists the stretches oldest first, a covered one with Statements and a gap with Gap, with the year in the dates only with all years', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);
    const lines = () =>
      panel
        .getByRole('region', { name: 'Coverage' })
        .getByRole('listitem')
        .elements()
        .map((line) => line.textContent);

    expect(lines()).toEqual(['1 Jan - 31 MarStatements', '1 Apr - 14 AprGap', '15 Apr - 31 DecStatements']);
    await screen.rerender(allYears());
    await expect.poll(() => lines()[0]).toBe('1 Jan 2025 - 31 Mar 2025Statements');
  });

  it('Statements names the files of the stretch and opens the page Statements on its imports', async () => {
    installApi();
    const open = vi.fn();
    const screen = await render(<PageLinksContext value={{ open }}>{page()}</PageLinksContext>);
    const panel = await openDetails(screen);

    const links = panel.getByRole('button', { name: 'Statements' });
    await links.nth(1).hover();
    const tip = screen.getByRole('tooltip');
    await expect.element(tip.getByText('spring.csv')).toBeVisible();
    await expect.element(tip.getByText('autumn.csv')).toBeVisible();
    await links.nth(1).click();
    expect(open.mock.calls).toEqual([[{ page: 'data/statements', filters: { import_id: ['24', '25'] } }]]);
  });

  it('a row without coverage says No days to check in this period', async () => {
    installApi({ balanceChecks: { details: detailsStub(detailsOf({ coverage: null, stretches: [] })) } });
    const screen = await render(page());

    const panel = await openDetails(screen, 'Revolut');
    await expect.element(panel.getByText('No days to check in this period.')).toBeVisible();
  });

  /** The cards of Written Balances, each as its texts. */
  const cards = (panel: ReturnType<Screen['getByRole']>) =>
    panel
      .getByRole('region', { name: 'Written Balances' })
      .getByRole('listitem')
      .elements()
      .map((card) => card.textContent);

  it('Written Balances lists a card per written balance with its description, date, amount, and On that day', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);

    expect(cards(panel)).toEqual([
      'Before holidays2025-12-2047,000.00 UAHOn that day47,150.00 UAHDifference+150.00 UAH',
      'Opening2025-01-0110,000.00 UAHOn that day10,000.00 UAH',
    ]);
  });

  it('a card without a difference shows a check mark, and one with a difference shows it on its own line, a positive one with +', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);
    const card = (text: string) =>
      panel.getByRole('region', { name: 'Written Balances' }).getByRole('listitem').filter({ hasText: text });

    await expect.element(card('Opening').getByRole('img', { name: 'No difference' })).toBeVisible();
    expect(card('Opening').getByText('Difference').query()).toBeNull();
    await expect.element(card('Before holidays').getByText('+150.00 UAH')).toBeVisible();
    expect(card('Before holidays').getByRole('img', { name: 'No difference' }).query()).toBeNull();
  });

  it('of written balances of one date only the first card shows the difference', async () => {
    const line = { date: '2025-11-30', description: null, on_that_day: 3420.5 };
    installApi({
      balanceChecks: {
        details: detailsStub(
          detailsOf({
            written: [
              { ...line, id: 1, amount: 2000, difference: 20.5 },
              { ...line, id: 2, amount: 1400, difference: null },
            ],
          }),
        ),
      },
    });
    const screen = await render(page());
    const panel = await openDetails(screen);

    expect(cards(panel)).toEqual([
      '2025-11-302,000.00 UAHOn that day3,420.50 UAHDifference+20.50 UAH',
      '2025-11-301,400.00 UAHOn that day3,420.50 UAH',
    ]);
    expect(panel.getByRole('img', { name: 'No difference' }).query()).toBeNull();
  });

  it('a row without a written balance says No written balances', async () => {
    installApi({ balanceChecks: { details: detailsStub(detailsOf({ written: [] })) } });
    const screen = await render(page());

    const panel = await openDetails(screen, 'Revolut');
    await expect.element(panel.getByText('No written balances')).toBeVisible();
  });

  /** Opens Add Written Balance of the first row. */
  async function openAdd(screen: Screen) {
    const panel = await openDetails(screen);
    await panel.getByRole('button', { name: 'Add' }).click();
    return screen.getByRole('dialog', { name: 'Add Written Balance' });
  }

  it('Add opens Add Written Balance, which names the account and asks for a date, an amount in the currency of the row, and a description, and writes a balance of that account and currency', async () => {
    const create = vi.fn<Api['balances']['create']>(() => Promise.resolve({ ok: true, data: {} as never }));
    installApi({ balances: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await expect.element(dialog.getByText('Black')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Date *' }).fill('2025-12-30');
    await dialog.getByRole('textbox', { name: 'Amount (UAH) *' }).fill('-12.5');
    await dialog.getByRole('textbox', { name: 'Description' }).fill('App');
    await dialog.getByRole('button', { name: 'Add' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create.mock.calls).toEqual([
      [{ account_id: 1, original_currency: 'UAH', date: '2025-12-30', original_amount: -12.5, description: 'App' }],
    ]);
  });

  it('an error of the write is shown under its field, and the dialog stays open', async () => {
    const create = vi.fn<Api['balances']['create']>(() =>
      Promise.resolve({ ok: false, issues: [{ field: 'original_amount', message: 'Original amount is required' }] }),
    );
    installApi({ balances: { create } });
    const screen = await render(page());
    const dialog = await openAdd(screen);

    await dialog.getByRole('button', { name: 'Add' }).click();
    await expect
      .element(dialog.getByRole('textbox', { name: 'Amount (UAH) *' }))
      .toHaveAccessibleDescription('Original amount is required');
    expect(create.mock.lastCall?.[0]).toMatchObject({ original_amount: null });
  });

  it('after Add the row and the details show the new written balance', async () => {
    let saved = false;
    const list = vi.fn<Api['balanceChecks']['list']>(() =>
      Promise.resolve({ items: [row(saved ? { written: 47350, difference: 0 } : {})], total: 1 }),
    );
    const details = vi.fn<Api['balanceChecks']['details']>(() =>
      Promise.resolve({
        ok: true,
        data: detailsOf({
          written: saved
            ? [{ id: 13, date: '2025-12-30', amount: 47350, description: 'New', on_that_day: 47350, difference: 0 }]
            : [],
        }),
      }),
    );
    const create = vi.fn<Api['balances']['create']>(() => {
      saved = true;
      return Promise.resolve({ ok: true, data: {} as never });
    });
    const onWrite = vi.fn();
    installApi({ balanceChecks: { list, details }, balances: { create } });
    const screen = await render(page({ onWrite }));
    const dialog = await openAdd(screen);
    await dialog.getByRole('textbox', { name: 'Amount (UAH) *' }).fill('47350');
    await dialog.getByRole('button', { name: 'Add' }).click();

    const panel = screen.getByRole('complementary', { name: 'Balance Check Details' });
    await expect.element(panel.getByText('New')).toBeVisible();
    await expect.poll(() => cells(screen, 'Monobank')[4]).toBe('47,350.00');
    expect(onWrite).toHaveBeenCalled();
  });

  it('Delete asks to confirm with the amount and the date, deletes the balance, and the row and the details follow', async () => {
    let deleted = false;
    const list = vi.fn<Api['balanceChecks']['list']>(() =>
      Promise.resolve({ items: [row(deleted ? { written: 10000 } : {})], total: 1 }),
    );
    const details = vi.fn<Api['balanceChecks']['details']>(() =>
      Promise.resolve({
        ok: true,
        data: detailsOf({ written: detailsOf().written.slice(deleted ? 1 : 0) }),
      }),
    );
    const batchDelete = vi.fn<Api['balances']['batchDelete']>(() => {
      deleted = true;
      return Promise.resolve({ ok: true, data: { deleted: 1, failed: 0, errors: [] } });
    });
    installApi({ balanceChecks: { list, details }, balances: { batchDelete } });
    const screen = await render(page());
    const panel = await openDetails(screen);

    await panel.getByRole('button', { name: 'Delete written balance of 47,000.00 UAH on 2025-12-20' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect.element(dialog.getByText('written balance of 47,000.00 UAH on 2025-12-20')).toBeVisible();
    expect(batchDelete).not.toHaveBeenCalled();
    await dialog.getByRole('button', { name: 'Delete' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(batchDelete.mock.calls).toEqual([[[11]]]);
    await expect.element(panel.getByText('Before holidays')).not.toBeInTheDocument();
    await expect.poll(() => cells(screen, 'Monobank')[4]).toBe('10,000.00');
  });

  it('a written balance has no Edit', async () => {
    installApi();
    const screen = await render(page());
    const panel = await openDetails(screen);

    expect(panel.getByRole('button', { name: /Edit/ }).query()).toBeNull();
  });
});
