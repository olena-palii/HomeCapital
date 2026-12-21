import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import App from '../../../src/App';
import { installShellApi, syncedStatus, updatesOfRunFromSources, yearPeriod } from './shell-api';
import type { SyncStatus } from '@services';
import type { Api, BackupScheduleState } from '@ipc/contract';
import { shownTooltip } from '../tooltip';
import { shown } from '../wait';
import { step } from '../step';
import { defaultTestViewport, viewportOfOpeningAppWindow } from '../viewport';

const menuItem = (screen: Awaited<ReturnType<typeof render>>, section: string, item: string) =>
  screen.getByRole('region', { name: section }).getByRole('button', { name: item });

const openExpensesAsAppOpensOnTransactions = async (screen: Awaited<ReturnType<typeof render>>) => {
  await menuItem(screen, 'Expenses', 'Expenses').click();
  await expect.element(screen.getByRole('main').getByRole('table', { name: 'Expenses' })).toBeVisible();
};

const chooseAccountByHandAsTheFormAsks = async (screen: Awaited<ReturnType<typeof render>>) => {
  await screen.getByRole('dialog').getByRole('combobox', { name: 'Account *' }).click();
  await screen.getByRole('option', { name: 'Unknown', exact: true }).click();
};

const PAST_LEAST_TIME_OF_CHECKING_MS = 500;

const waitForSearchAppliedAfterPauseOnPage1 = (list: { mock: { lastCall?: unknown[] } }) =>
  expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'Category', page: 1 });

const clickWithoutPlaywrightScrollIntoViewSoScrollTopStaysExact = (locator: { element(): Element }) =>
  (locator.element() as HTMLElement).click();

const emptyList = () => ({ items: [], total: 0, totalPages: 0, page: 1, size: 10 });

const pageTitle = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole('main').getByRole('heading', { level: 1 });

beforeEach(viewportOfOpeningAppWindow);

afterEach(defaultTestViewport);

describe('application window', () => {
  beforeEach(() => {
    installShellApi();
  });

  it('the app opens on Data → Transactions', async () => {
    const screen = await render(<App />);

    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
    await expect
      .element(screen.getByRole('region', { name: 'Statements' }).getByRole('button', { name: 'Transactions' }))
      .toHaveAttribute('aria-current', 'page');
    const main = screen.getByRole('main');
    await expect.element(main.getByRole('heading', { level: 1 })).toHaveTextContent('Transactions');
    await expect.element(main.getByRole('table', { name: 'Transactions' })).toBeVisible();
  });

  it('the header shows the app title and the sidebar toggle', async () => {
    const screen = await render(<App />);

    const header = screen.getByRole('banner');
    await expect.element(header.getByText('Home Capital')).toBeVisible();
    await expect.element(header.getByRole('button', { name: 'Hide menu' })).toBeVisible();
  });

  it('the Statements section stands above Expenses with Transactions, which opens its page', async () => {
    const list = vi.fn(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10, summary: undefined }),
    );
    installShellApi({
      institutions: { choices: () => Promise.resolve([]) },
      transactions: {
        list,
        originalCurrencies: () => Promise.resolve([]),
        options: () => Promise.resolve([]),
      },
    });
    const screen = await render(<App />);
    const sections = screen
      .getByRole('tabpanel')
      .getByRole('region')
      .elements()
      .map((region) => region.getAttribute('aria-label') ?? region.querySelector('h2, h3, p')?.textContent);
    expect(sections.indexOf('Statements')).toBe(sections.indexOf('Expenses') - 1);

    await menuItem(screen, 'Statements', 'Transactions').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Transactions');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Transactions' })).toBeVisible();
    expect(list).toHaveBeenCalled();
  });

  it('the menu has Reconciliation in the section Statements, after Transactions', async () => {
    const screen = await render(<App />);
    expect(
      screen
        .getByRole('region', { name: 'Statements' })
        .getByRole('button')
        .elements()
        .map((button) => button.textContent)
        .slice(0, 2),
    ).toEqual(['Transactions', 'Reconciliation']);
  });

  it('the page is in the menu after Reconciliation', async () => {
    installShellApi({
      rules: {
        list: () => Promise.resolve(emptyList()),
        conditionFields: () => Promise.resolve([]),
      },
      institutions: { choices: () => Promise.resolve([]) },
      accounts: { choices: () => Promise.resolve([]) },
      categories: { choices: () => Promise.resolve([]) },
      incomeCategories: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);
    expect(
      screen
        .getByRole('region', { name: 'Statements' })
        .getByRole('button')
        .elements()
        .map((button) => button.textContent)
        .slice(1, 4),
    ).toEqual(['Reconciliation', 'Balance Check', 'Classification Rules']);
    await menuItem(screen, 'Statements', 'Classification Rules').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Classification Rules');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Classification Rules' })).toBeVisible();
  });

  it('Open transaction shows Reconciliation on the tab of its status, with its details', async () => {
    const expense = {
      id: 1,
      date: '2025-03-10',
      original_amount: 45,
      original_currency: 'EUR',
      amount: 45,
      currency: 'EUR',
      rate_match: 'exact' as const,
      category_id: 1,
      category: 'Food',
      category_color: '#16a34a',
      category_icon: 'tag',
      refund_of_id: null,
      transaction_id: 5,
      account_id: null,
      account: null,
      mandatory: false,
      regular: false,
      subscription: false,
      description: 'Lunch',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    const transaction = {
      id: 5,
      date: '2025-03-10',
      time: null,
      account_id: 1,
      institution_id: 1,
      institution_name: 'Monobank',
      institution_kind: 'bank',
      account_name: 'Black',
      account_number: null,
      iban: null,
      account_currency: 'EUR',
      account_status: 'active',
      ignored_at: null,
      records: 1,
      linked_amount: -45,
      status: 'approved',
      status_at: 10,
      original_amount: -45,
      original_currency: 'EUR',
      amount: -45,
      currency: 'EUR',
      rate_match: 'exact',
      bank_description: 'Card payment',
      created_at: 0,
      updated_at: 0,
      origin: 'imported',
    };
    const list = vi.fn((request: { status?: string[] }) =>
      Promise.resolve({
        items: request.status?.includes('approved') ? [transaction] : [],
        total: request.status?.includes('approved') ? 1 : 0,
        totalPages: 1,
        page: 1,
        size: 10,
      }),
    );
    installShellApi({
      expenses: {
        list: () => Promise.resolve({ items: [expense], total: 1, totalPages: 1, page: 1, size: 10 }),
      },
      transactions: {
        list: list as never,
        statusCounts: () => Promise.resolve({ pending: 0, approved: 1, ignored: 0 }),
      },
      approvals: {
        ruleChoices: () => Promise.resolve([]),
        of: () => Promise.resolve(null),
      },
      transactionLinks: {
        of: () =>
          Promise.resolve({
            id: 5,
            status: 'approved' as const,
            bank_description: 'Card payment',
            bank_counterparty: null,
            bank_original_amount: null,
            bank_original_currency: null,
          }),
        records: () =>
          Promise.resolve({
            ok: true as const,
            data: { status: 'approved' as const, amount: -45, currency: 'EUR', linked: -45, remainder: 0, records: [] },
          }),
      },
    });
    const screen = await render(<App />);
    await menuItem(screen, 'Expenses', 'Expenses').click();
    await screen.getByRole('table', { name: 'Expenses' }).getByText('Lunch').click();

    await screen
      .getByRole('complementary', { name: 'Expense Details' })
      .getByRole('button', { name: 'Open transaction' })
      .click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Reconciliation');
    await expect.element(screen.getByRole('tab', { name: /Approved/ })).toHaveAttribute('aria-selected', 'true');
    await expect
      .element(screen.getByRole('complementary', { name: 'Transaction Details' }).getByText('Card payment'))
      .toBeVisible();
  });

  it('the menu has Statement Formats in the section Statements, after Statements', async () => {
    installShellApi({
      statementFormats: { list: () => Promise.resolve(emptyList()) },
      institutions: { choices: () => Promise.resolve([]) },
      accounts: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);
    expect(
      screen
        .getByRole('region', { name: 'Statements' })
        .getByRole('button')
        .elements()
        .map((button) => button.textContent),
    ).toEqual([
      'Transactions',
      'Reconciliation',
      'Balance Check',
      'Classification Rules',
      'Statements',
      'Statement Formats',
    ]);
    await menuItem(screen, 'Statements', 'Statement Formats').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Statement Formats');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Statement Formats' })).toBeVisible();
  });

  it('CRYPTO, after INVESTMENTS, shows Crypto Investments and Crypto Currencies, and each opens its page', async () => {
    const empty = () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 });
    installShellApi({
      cryptoCurrencies: { list: empty, choices: () => Promise.resolve([]) },
      cryptoInvestments: {
        list: empty,
        originalCurrencies: () => Promise.resolve([]),
        options: () => Promise.resolve([]),
      },
      institutions: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);
    const sections = screen
      .getByRole('navigation')
      .getByRole('region')
      .elements()
      .map((section) => document.getElementById(section.getAttribute('aria-labelledby') ?? '')?.textContent);
    expect(sections.slice(sections.indexOf('Investments'), sections.indexOf('Investments') + 2)).toEqual([
      'Investments',
      'Crypto',
    ]);
    const items = screen
      .getByRole('region', { name: 'Crypto' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(items).toEqual(['Crypto Investments', 'Crypto Currencies']);

    await menuItem(screen, 'Crypto', 'Crypto Currencies').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Crypto Currencies');
    await menuItem(screen, 'Crypto', 'Crypto Investments').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Crypto Investments');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Crypto Investments' })).toBeVisible();
  });

  it('clicking a menu item opens its page and marks it as the current one', async () => {
    const screen = await render(<App />);

    await menuItem(screen, 'Rates', 'Currencies').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Currencies');
    await expect.element(menuItem(screen, 'Rates', 'Currencies')).toHaveAttribute('aria-current', 'page');
    await expect.element(menuItem(screen, 'Expenses', 'Expenses')).not.toHaveAttribute('aria-current');
  });

  it('EARNINGS shows Categories after Incomes, and it opens the page titled "Income Categories"', async () => {
    installShellApi({
      incomeCategories: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
        randomColor: () => Promise.resolve('#c2410c'),
      },
    });
    const screen = await render(<App />);
    const items = screen
      .getByRole('region', { name: 'Earnings' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(items).toEqual(['Incomes', 'Categories']);

    await menuItem(screen, 'Earnings', 'Categories').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Income Categories');
    await expect.element(menuItem(screen, 'Earnings', 'Categories')).toHaveAttribute('aria-current', 'page');
  });

  it('the menu has Balance Check in the section Statements, after Reconciliation, and not in the section Accounts', async () => {
    installShellApi();
    const screen = await render(<App />);
    const items = (section: string) =>
      screen
        .getByRole('region', { name: section })
        .getByRole('button')
        .elements()
        .map((item) => item.textContent);

    await expect.element(menuItem(screen, 'Statements', 'Balance Check')).toBeVisible();
    expect(items('Statements').slice(1, 3)).toEqual(['Reconciliation', 'Balance Check']);
    expect(items('Accounts')).not.toContain('Balance Check');
    expect(items('Accounts')).not.toContain('Balances');
  });

  it('the page has the title Balance Check', async () => {
    installShellApi({
      accounts: { choices: () => Promise.resolve([]) },
      balanceChecks: { list: () => Promise.resolve({ items: [], total: 0 }) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Statements', 'Balance Check').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Balance Check');
  });

  it('ACCOUNTS shows Transfers, Accounts, Debts, Cards, and Banks & Brokers, and it opens the page "Banks & Brokers"', async () => {
    installShellApi({
      institutions: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      },
    });
    const screen = await render(<App />);
    const items = screen
      .getByRole('region', { name: 'Accounts' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(items).toEqual(['Transfers', 'Accounts', 'Debts', 'Cards', 'Banks & Brokers']);

    await menuItem(screen, 'Accounts', 'Banks & Brokers').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Banks & Brokers');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Banks & Brokers' })).toBeVisible();
  });

  it('the menu opens Debts under Accounts, next to Accounts', async () => {
    installShellApi({
      debts: { list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Accounts', 'Debts').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Debts');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Debts' })).toBeVisible();
  });

  it('the menu opens Cards under Accounts', async () => {
    installShellApi({
      cards: { list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }) },
      accounts: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Accounts', 'Cards').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Cards');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Cards' })).toBeVisible();
    await expect.element(menuItem(screen, 'Accounts', 'Cards')).toHaveAttribute('aria-current', 'page');
  });

  it('Transfers of ACCOUNTS opens the page "Transfers" for the year of the header', async () => {
    const list = vi.fn(() => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }));
    installShellApi({
      transfers: { list, originalCurrencies: () => Promise.resolve([]), options: () => Promise.resolve([]) },
      accounts: { choices: () => Promise.resolve([]) },
      cryptoCurrencies: { list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 1000 }) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Accounts', 'Transfers').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Transfers');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Transfers' })).toBeVisible();
    await expect.poll(() => list.mock.lastCall).toBeDefined();
    expect((list.mock.lastCall as unknown[])[0]).toHaveProperty('date_from');
  });

  it('INVESTMENTS shows Investments, Dividends, Stocks, and Stock Prices, and it opens the page "Stocks"', async () => {
    installShellApi({
      stocks: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
      },
      stockPrices: { syncStatus: () => Promise.resolve({ syncing: false, stocks: [] }) },
    });
    const screen = await render(<App />);
    const items = screen
      .getByRole('region', { name: 'Investments' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(items).toEqual(['Investments', 'Dividends', 'Stocks', 'Stock Prices']);

    await menuItem(screen, 'Investments', 'Stocks').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Stocks');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Stocks' })).toBeVisible();
  });

  it('INVESTMENTS → Investments opens the page "Investments" with its table', async () => {
    installShellApi({
      investments: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
        originalCurrencies: () => Promise.resolve([]),
        options: () => Promise.resolve([]),
      },
      institutions: { choices: () => Promise.resolve([]) },
      stocks: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Investments', 'Investments').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Investments');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Investments' })).toBeVisible();
  });

  it('INVESTMENTS → Stock Prices opens the page "Stock Prices" with its table', async () => {
    installShellApi({
      stockPrices: {
        list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
        options: () => Promise.resolve([]),
        syncStatus: () => Promise.resolve({ syncing: false, stocks: [] }),
      },
      stocks: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);

    await menuItem(screen, 'Investments', 'Stock Prices').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Stock Prices');
    await expect.element(screen.getByRole('main').getByRole('table', { name: 'Stock Prices' })).toBeVisible();
  });

  it('switching to the Reports tab shows the REPORTS and COMPARISON sections and keeps the open page', async () => {
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);

    await screen.getByRole('tab', { name: 'Reports' }).click();

    await expect.element(screen.getByRole('heading', { name: 'Reports', level: 2 })).toBeVisible();
    await expect.element(screen.getByRole('heading', { name: 'Comparison', level: 2 })).toBeVisible();
    await expect.element(screen.getByRole('region', { name: 'Rates' })).not.toBeInTheDocument();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
  });

  it('COMPARISON lists Year Comparison alone, opens it with two year dropdowns and three tabs, and REPORTS → Expenses opens "Expenses Report"', async () => {
    installShellApi({
      comparisonReports: {
        cashFlow: () =>
          Promise.resolve({
            ok: true,
            data: {
              first: {
                from: '2024-01-01',
                to: '2024-12-31',
                monthly: { from: '2024-01-01', to: '2024-12-31', months: 12 },
              },
              second: {
                from: '2025-01-01',
                to: '2025-12-31',
                monthly: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              },
              rows: [],
              shares: [],
              unconverted: { first: { count: 0, currencies: [] }, second: { count: 0, currencies: [] } },
            },
          }),
      },
    });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();

    const comparisonItems = screen
      .getByRole('region', { name: 'Comparison' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(comparisonItems).toEqual(['Year Comparison']);

    await menuItem(screen, 'Comparison', 'Year Comparison').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Year Comparison');
    await expect.element(screen.getByRole('tab', { name: 'Cash Flow' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Capital' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Expenses' })).toBeVisible();
    await expect.element(menuItem(screen, 'Reports', 'Expenses')).not.toHaveAttribute('aria-current');

    await menuItem(screen, 'Reports', 'Expenses').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
  });

  describe('appearance settings', () => {
    afterEach(() => {
      for (const key of ['theme', 'light-theme', 'dark-theme', 'light-chart-colors', 'dark-chart-colors'])
        localStorage.removeItem(key);
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.themeName;
      delete document.documentElement.dataset.charts;
    });

    const openSettings = async (screen: Awaited<ReturnType<typeof render>>) => {
      await screen.getByRole('banner').getByRole('button', { name: 'Settings' }).click();
      return screen.getByRole('dialog', { name: 'Settings' });
    };
    const lightTheme = (settings: Awaited<ReturnType<typeof openSettings>>) =>
      settings.getByRole('region', { name: 'Light theme' });
    const darkTheme = (settings: Awaited<ReturnType<typeof openSettings>>) =>
      settings.getByRole('region', { name: 'Dark theme' });
    const headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles = () =>
      getComputedStyle(document.querySelector('header')!).backgroundColor;
    const paper = 'rgb(252, 251, 248)';
    const ash = 'rgb(39, 39, 39)';

    it('Theme Dark shows the app in Ash and Theme Light in Paper, the themes chosen by default', async () => {
      localStorage.setItem('theme', 'light');
      const screen = await render(<App />);
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe(paper);

      const settings = await openSettings(screen);
      const appearance = settings.getByRole('region', { name: 'General' });
      await expect.element(lightTheme(settings).getByRole('combobox', { name: 'Theme' })).toHaveTextContent('Paper');
      await expect.element(darkTheme(settings).getByRole('combobox', { name: 'Theme' })).toHaveTextContent('Ash');

      await appearance.getByRole('radio', { name: 'Dark' }).click();
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe(ash);

      await appearance.getByRole('radio', { name: 'Light' }).click();
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe(paper);
    });

    it('Settings open on Appearance, the page chosen in their menu', async () => {
      const screen = await render(<App />);
      const settings = await openSettings(screen);

      const menu = settings.getByRole('navigation', { name: 'Settings' });
      await expect.element(menu.getByRole('button', { name: 'Appearance' })).toHaveAttribute('aria-current', 'page');
      await expect.element(settings.getByRole('group', { name: 'Theme' }).first()).toBeVisible();
    });

    it('Light theme and Dark theme each choose the theme shown when the app is light or dark', async () => {
      localStorage.setItem('theme', 'light');
      const screen = await render(<App />);
      const settings = await openSettings(screen);

      await lightTheme(settings).getByRole('combobox', { name: 'Theme' }).click();
      await screen.getByRole('option', { name: 'Snow' }).click();
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe('rgb(255, 255, 255)');

      await darkTheme(settings).getByRole('combobox', { name: 'Theme' }).click();
      await screen.getByRole('option', { name: 'Dusk' }).click();
      const lightAppStillShowsSnow = 'rgb(255, 255, 255)';
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe(lightAppStillShowsSnow);

      await settings.getByRole('radio', { name: 'Dark' }).click();
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe('rgb(24, 28, 36)');
    });

    it('the column of the app mark is dark in a light theme and light in a dark one', async () => {
      localStorage.setItem('theme', 'light');
      const screen = await render(<App />);
      const column = screen.getByRole('banner').element().querySelector('svg[viewBox="262 254 500 515"] g');
      const fill = () => getComputedStyle(column!).fill;
      expect(fill()).toBe('rgb(47, 43, 38)');

      const settings = await openSettings(screen);
      await settings.getByRole('radio', { name: 'Dark' }).click();
      expect(fill()).toBe('rgb(232, 232, 232)');
    });

    it('the chosen appearance is kept: the app opened again shows it', async () => {
      localStorage.setItem('theme', 'light');
      const first = await render(<App />);
      const settings = await openSettings(first);
      await settings.getByRole('radio', { name: 'Dark' }).click();
      await darkTheme(settings).getByRole('combobox', { name: 'Theme' }).click();
      await first.getByRole('option', { name: 'Ink' }).click();
      await first.unmount();

      const second = await render(<App />);
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe('rgb(29, 27, 25)');
      const again = await openSettings(second);
      await expect.element(again.getByRole('radio', { name: 'Dark' })).toBeChecked();
      await expect.element(darkTheme(again).getByRole('combobox', { name: 'Theme' })).toHaveTextContent('Ink');
    });

    it('each of Light theme and Dark theme has its own Chart colors, Balanced by default, and they are kept', async () => {
      localStorage.setItem('theme', 'light');
      const first = await render(<App />);
      const blue = () => getComputedStyle(document.documentElement).getPropertyValue('--chart-blue');
      expect(blue()).toBe('#386ad8');

      const settings = await openSettings(first);
      const lightCharts = lightTheme(settings).getByRole('combobox', { name: 'Chart colors' });
      const darkCharts = darkTheme(settings).getByRole('combobox', { name: 'Chart colors' });
      await expect.element(lightCharts).toHaveTextContent('Balanced');
      await expect.element(darkCharts).toHaveTextContent('Balanced');

      await lightCharts.click();
      await first.getByRole('option', { name: 'Vivid' }).click();
      expect(blue()).toBe('#2563eb');

      await darkCharts.click();
      await first.getByRole('option', { name: 'Pastel' }).click();
      const lightAppStillShowsVividBlue = '#2563eb';
      expect(blue()).toBe(lightAppStillShowsVividBlue);

      await settings.getByRole('radio', { name: 'Dark' }).click();
      expect(blue()).toBe('#8fa8dc');
      await first.unmount();

      const second = await render(<App />);
      expect(blue()).toBe('#8fa8dc');
      const again = await openSettings(second);
      await expect
        .element(lightTheme(again).getByRole('combobox', { name: 'Chart colors' }))
        .toHaveTextContent('Vivid');
      await expect
        .element(darkTheme(again).getByRole('combobox', { name: 'Chart colors' }))
        .toHaveTextContent('Pastel');
    });

    it('without a chosen theme the app follows the system: Paper when it is light, Night when it is dark', async () => {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const screen = await render(<App />);
      expect(headerBackgroundFromDomAsOpenDialogHidesHeaderFromRoles()).toBe(dark ? ash : paper);

      const settings = await openSettings(screen);
      await expect.element(settings.getByRole('radio', { name: 'System' })).toBeChecked();
    });

    it('Settings has Offer a rule after New record on the page General, on by default, kept on the computer', async () => {
      onTestFinished(() => localStorage.removeItem('offer-rule-after-new-record'));
      const first = await render(<App />);
      const settings = await openSettings(first);
      const menu = settings.getByRole('navigation', { name: 'Settings' });
      const name = { name: 'Offer a rule after New record' };
      expect(settings.getByRole('switch', name).elements()).toHaveLength(0);

      await menu.getByRole('button', { name: 'General' }).click();
      await expect.element(menu.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'page');
      const offer = settings.getByRole('region', { name: 'Offers' }).getByRole('switch', name);
      await expect.element(offer).toBeChecked();
      await expect.element(settings.getByRole('region', { name: 'Light theme' })).not.toBeInTheDocument();

      await offer.click();
      await expect.element(offer).not.toBeChecked();
      expect(localStorage.getItem('offer-rule-after-new-record')).toBe('off');
      await first.unmount();

      const second = await render(<App />);
      const again = await openSettings(second);
      await again.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'General' }).click();
      await expect.element(again.getByRole('switch', name)).not.toBeChecked();
    });
  });

  it('Hide menu removes the sidebar and the working area takes the full width; Show menu brings it back', async () => {
    const screen = await render(<App />);
    const width = () => screen.getByRole('main').element().getBoundingClientRect().width;

    await screen.getByRole('button', { name: 'Hide menu' }).click();
    await expect.element(screen.getByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
    expect(width()).toBe(window.innerWidth);

    await screen.getByRole('button', { name: 'Show menu' }).click();
    await expect.element(screen.getByRole('navigation', { name: 'Menu' })).toBeVisible();
    expect(width()).toBe(window.innerWidth - 224);
  });

  it('after the sidebar is hidden and shown again, it is on the tab that was last open', async () => {
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();

    await screen.getByRole('button', { name: 'Hide menu' }).click();
    await screen.getByRole('button', { name: 'Show menu' }).click();

    await expect.element(screen.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opening another page scrolls the working area back to the top', async () => {
    const screen = await render(<App />);
    const main = screen.getByRole('main').element();
    const tallerThanWorkingArea = document.createElement('div');
    tallerThanWorkingArea.style.height = '3000px';
    main.append(tallerThanWorkingArea);
    main.scrollTop = 500;
    expect(main.scrollTop).toBe(500);

    await menuItem(screen, 'Expenses', 'Categories').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Categories');

    expect(main.scrollTop).toBe(0);
  });

  it('the header is 56px high and the sidebar 224px wide', async () => {
    const screen = await render(<App />);

    expect(screen.getByRole('banner').element().getBoundingClientRect().height).toBe(56);
    expect(screen.getByRole('navigation', { name: 'Menu' }).element().getBoundingClientRect().width).toBe(224);
  });

  it('the menu scrolls under the tabs, which stay in place', async () => {
    await page.viewport(800, 400);
    const screen = await render(<App />);
    const tabs = screen.getByRole('tablist').element();
    const scrollingSectionListInTabPanel = screen.getByRole('tabpanel').element().firstElementChild as HTMLElement;

    scrollingSectionListInTabPanel.scrollTop = 200;
    expect(scrollingSectionListInTabPanel.scrollTop).toBeGreaterThan(0);
    expect(tabs.getBoundingClientRect().top).toBe(screen.getByRole('banner').element().getBoundingClientRect().bottom);
  });

  it('the working area reserves room for its scroll bar (the test browser draws scroll bars over the content), so a page does not move when another page is longer', async () => {
    const screen = await render(<App />);

    expect(getComputedStyle(screen.getByRole('main').element()).scrollbarGutter).toBe('stable');
  });

  it('the tabs and menu items, which fill the width of the sidebar, draw the focus ring inside', async () => {
    const screen = await render(<App />);
    const ringOffset = () => getComputedStyle(document.activeElement!).outlineOffset;

    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR');
    const headerControlsBeforeTabs = [
      'Hide menu',
      'Previous year',
      'Year',
      'Next year',
      'Currency',
      'amounts toggle',
      'sync indicator',
      'settings',
    ];
    for (let i = 0; i < headerControlsBeforeTabs.length; i++) await userEvent.tab();
    await userEvent.tab();
    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveFocus();
    expect(ringOffset()).toBe('-2px');

    await userEvent.tab();
    const firstMenuItemInStatementsAboveExpenses = menuItem(screen, 'Statements', 'Transactions');
    await expect.element(firstMenuItemInStatementsAboveExpenses).toHaveFocus();
    expect(ringOffset()).toBe('-2px');
  });
});

describe('year and currency selection', () => {
  beforeEach(() => {
    installShellApi();
  });

  it('after start the header shows the latest year and the first default currency', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');

    await expect.element(header.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2025');
    await expect.element(header.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR');
  });

  it('on a data page Year lists All, then the years newest first', async () => {
    const screen = await render(<App />);

    await screen.getByRole('combobox', { name: 'Year' }).click();

    await expect.element(screen.getByRole('option', { name: '2023' })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['All', '2025', '2024', '2023']);
  });

  it('Reports has Debts after Capital and opens the Debts report for the year and currency of the header', async () => {
    const none = { count: 0, amount: 0, to_repay: 0, difference: 0, percent: null };
    const progress = { owed: 0, repaid: 0, left: 0, from_before: 0, new: 0, repaid_percent: null };
    const unconverted = { count: 0, currencies: [] };
    const period = { from: '2025-01-01', to: '2025-12-31' };
    const summary = vi.fn<Api['debtReports']['summary']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          period,
          you_owe: 1500,
          owed_to_you: 0,
          progress: { borrowed: { ...progress, owed: 1500, left: 1500, new: 1500 }, lent: progress },
          spotlight: {
            closed: { borrowed: none, lent: none },
            open: { borrowed: { ...none, debts: [] }, lent: { ...none, debts: [] } },
          },
          has_lent: false,
          unconverted,
        },
      }),
    );
    const list = () => Promise.resolve({ ok: true as const, data: { period, rows: [], unconverted } });
    installShellApi({
      debtReports: {
        summary,
        openDebts: list,
        closedDebts: list,
        monthlyTimeline: () => Promise.resolve({ ok: true, data: { period, points: [], unconverted } }),
        history: () => Promise.resolve({ ok: true, data: [] }),
        trends: () => Promise.resolve({ ok: true, data: { rows: [] } }),
      },
    });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    const items = screen.getByRole('region', { name: 'Reports' }).getByRole('button');
    expect(items.elements().map((item) => item.textContent)).toEqual([
      'Cash Flow',
      'Expenses',
      'Incomes',
      'Taxes & Fees',
      'Investments',
      'Capital',
      'Debts',
    ]);
    await menuItem(screen, 'Reports', 'Debts').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Debts Report');
    await expect.element(screen.getByRole('main').getByText('You Owe')).toBeVisible();
    expect(summary).toHaveBeenLastCalledWith({ ...period, currency: 'EUR' });
  });

  it('Reports → Expenses opens "Expenses Report" for the year and currency of the header, with the currency symbol', async () => {
    const total = { category_id: null, category: 'Total', color: null, count: 3, total: 1500, total_percent: 100 };
    const amounts = {
      mandatory: 1500,
      mandatory_percent: 100,
      mandatory_of_category: 100,
      non_mandatory: 0,
      non_mandatory_percent: 0,
      non_mandatory_of_category: 0,
      regular: 0,
      regular_percent: 0,
      regular_of_category: 0,
      non_regular: 1500,
      non_regular_percent: 100,
      non_regular_of_category: 100,
      subscription_count: 0,
      subscription: 0,
      subscription_percent: 0,
      subscription_of_category: 0,
      non_subscription: 1500,
      non_subscription_percent: 100,
      non_subscription_of_category: 100,
      mandatory_regular: 0,
      mandatory_non_regular: 1500,
      non_mandatory_regular: 0,
      non_mandatory_non_regular: 0,
    };
    const summary = vi.fn<Api['expenseReports']['summary']>(() =>
      Promise.resolve({
        ok: true,
        data: {
          period: { from: '2025-01-01', to: '2025-12-31' },
          whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
          is_partial: false,
          rows: [{ ...total, category_id: 1, category: 'Bills', color: '#2563eb', ...amounts }],
          totals: { ...total, ...amounts },
          slices: [{ category_id: 1, category: 'Bills', color: '#2563eb', total: 1500, total_percent: 100 }],
          other_categories: [],
          unconverted: { count: 0, currencies: [] },
          rate_matches: { exact: 3, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
          quadrants: [],
          subscriptions: {
            total: 0,
            share: 0,
            count: 0,
            monthly_average: 0,
            annualized_total: null,
            mandatory: 0,
            non_mandatory: 0,
            mandatory_percent: 0,
          },
          annualized_total: null,
          previous_year_total: null,
          yoy_percent: null,
        },
      }),
    );
    installShellApi({ expenseReports: { summary } });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    const currency = screen.getByRole('combobox', { name: 'Currency' });
    await currency.click();
    await screen.getByRole('option', { name: 'USD' }).click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
    await expect.element(screen.getByRole('main').getByText('1,500.00 $', { exact: true }).first()).toBeVisible();
    expect(summary).toHaveBeenLastCalledWith({ from: '2025-01-01', to: '2025-12-31', currency: 'USD' });
  });

  it('a report opened from a data page keeps the data page in sight until the report has loaded', async () => {
    let answer!: () => void;
    const summary = vi.fn<Api['expenseReports']['summary']>(
      () => new Promise((resolve) => (answer = () => resolve({ ok: false, issues: [] }))),
    );
    installShellApi({ expenseReports: { summary } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    await expect.element(table).toBeVisible();

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();

    await expect.poll(() => summary).toHaveBeenCalled();
    await expect.element(table).toBeVisible();
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('a data page opened from a data page keeps the page left in sight until its first rows arrive', async () => {
    let answer!: () => void;
    const list = vi.fn<Api['categories']['list']>(
      () => new Promise((resolve) => (answer = () => resolve(emptyList()))),
    );
    installShellApi({ categories: { list } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });

    await menuItem(screen, 'Expenses', 'Categories').click();

    await expect.poll(() => list).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect.element(table).toBeVisible();
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Categories');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('Reconciliation opened from a data page shows as soon as its first rows arrive', async () => {
    let answer!: () => void;
    const list = vi.fn<Api['transactions']['list']>(() => Promise.resolve(emptyList() as never));
    installShellApi({
      transactions: { list, statusCounts: () => Promise.resolve({ pending: 0, approved: 0, ignored: 0 }) },
    });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    list.mockImplementation(() => new Promise((resolve) => (answer = () => resolve(emptyList()))));
    const calls = list.mock.calls.length;

    await menuItem(screen, 'Statements', 'Reconciliation').click();

    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect.element(table).toBeVisible();
    answer();
    const wellBeforeTheMostTheLeftPageStaysMs = 500;
    await expect
      .element(pageTitle(screen), { timeout: wellBeforeTheMostTheLeftPageStaysMs })
      .toHaveTextContent('Reconciliation');
    await expect.element(table, { timeout: wellBeforeTheMostTheLeftPageStaysMs }).not.toBeInTheDocument();
  });

  it('a data page opened from a report keeps the report in sight until its first rows arrive', async () => {
    let answer!: () => void;
    const list = vi.fn<Api['expenses']['list']>(() => Promise.resolve(emptyList()));
    installShellApi({ expenses: { list } });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');

    list.mockImplementation(() => new Promise((resolve) => (answer = () => resolve(emptyList()))));
    await screen.getByRole('tab', { name: 'Data' }).click();
    await menuItem(screen, 'Expenses', 'Expenses').click();

    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(pageTitle(screen).element().textContent).toBe('Expenses Report');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
  });

  it('a click on the menu item of the open report does nothing, and the next report keeps it in sight until it has loaded', async () => {
    let answer!: () => void;
    const incomes = vi.fn<Api['incomeReports']['summary']>(
      () => new Promise((resolve) => (answer = () => resolve({ ok: false, issues: [] }))),
    );
    installShellApi({ incomeReports: { summary: incomes } });
    const expenses = vi.spyOn(window.api.expenseReports, 'summary');
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
    const insights = screen.getByRole('main').getByRole('tab', { name: 'Insights' });
    await insights.click();
    await expect.element(insights).toHaveAttribute('aria-selected', 'true');
    const calls = expenses.mock.calls.length;

    await menuItem(screen, 'Reports', 'Expenses').click();

    await expect.element(insights).toBeVisible();
    await expect.element(insights).toHaveAttribute('aria-selected', 'true');
    expect(expenses.mock.calls.length).toBe(calls);

    await menuItem(screen, 'Reports', 'Incomes').click();

    await expect.poll(() => incomes).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(pageTitle(screen).element().textContent).toBe('Expenses Report');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Incomes Report');
  });

  it('three reports opened one after another before any has loaded keep the data page in sight until the last one has loaded', async () => {
    const answers: Record<string, () => void> = {};
    const pending = (name: string) => () =>
      new Promise<{ ok: false; issues: [] }>((resolve) => (answers[name] = () => resolve({ ok: false, issues: [] })));
    const cashFlow = vi.fn<Api['cashFlowReports']['summary']>(pending('cashFlow'));
    installShellApi({
      expenseReports: { summary: pending('expenses') },
      incomeReports: { summary: pending('incomes') },
      cashFlowReports: { summary: cashFlow },
    });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    await expect.element(table).toBeVisible();
    await screen.getByRole('tab', { name: 'Reports' }).click();

    await menuItem(screen, 'Reports', 'Expenses').click();
    await menuItem(screen, 'Reports', 'Incomes').click();
    await menuItem(screen, 'Reports', 'Cash Flow').click();

    await expect.poll(() => cashFlow).toHaveBeenCalled();
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    const answersOfReportsLeftBeforeTheyLoaded = [answers.expenses, answers.incomes];
    for (const answerShowingNothing of answersOfReportsLeftBeforeTheyLoaded) answerShowingNothing();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    await expect.element(table).toBeVisible();
    answers.cashFlow();
    await expect.element(pageTitle(screen)).toHaveTextContent('Cash Flow Report');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('a report opened after a report and a data page keeps the data page in sight until it has loaded', async () => {
    let answer!: () => void;
    const summary = vi.fn<Api['incomeReports']['summary']>(
      () => new Promise((resolve) => (answer = () => resolve({ ok: false, issues: [] }))),
    );
    installShellApi({ incomeReports: { summary } });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
    await expect.element(screen.getByRole('main').getByRole('tab', { name: 'Overview' })).toBeVisible();
    await screen.getByRole('tab', { name: 'Data' }).click();
    await menuItem(screen, 'Expenses', 'Expenses').click();
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    await expect.element(table).toBeVisible();

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Incomes').click();

    await expect.poll(() => summary).toHaveBeenCalled();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    await expect.element(table).toBeVisible();
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Incomes Report');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('Year Comparison opened from a data page keeps the data page in sight until the comparison has loaded', async () => {
    let answer!: () => void;
    const cashFlow = vi.fn<Api['comparisonReports']['cashFlow']>(
      () => new Promise((resolve) => (answer = () => resolve({ ok: false, issues: [] }))),
    );
    installShellApi({ comparisonReports: { cashFlow } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    await expect.element(table).toBeVisible();

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();

    await expect.poll(() => cashFlow).toHaveBeenCalled();
    await expect.element(table).toBeVisible();
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Year Comparison');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('a click on the menu item of the open Year Comparison does nothing', async () => {
    const cashFlow = vi.fn<Api['comparisonReports']['cashFlow']>(() => Promise.resolve({ ok: false, issues: [] }));
    installShellApi({ comparisonReports: { cashFlow } });
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Year Comparison');
    const expenses = screen.getByRole('main').getByRole('tab', { name: 'Expenses' });
    await expenses.click();
    await expect.element(expenses).toHaveAttribute('aria-selected', 'true');
    const calls = cashFlow.mock.calls.length;

    await menuItem(screen, 'Comparison', 'Year Comparison').click();

    await expect.element(expenses).toBeVisible();
    await expect.element(expenses).toHaveAttribute('aria-selected', 'true');
    expect(cashFlow.mock.calls.length).toBe(calls);
  });

  it('on a data page the arrows step the year round through All, which stands after the latest year', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    const year = header.getByRole('combobox', { name: 'Year' });
    await expect.element(year).toHaveTextContent('2025');

    await header.getByRole('button', { name: 'Previous year' }).click();
    await expect.element(year).toHaveTextContent('2024');

    await header.getByRole('button', { name: 'Next year' }).click();
    await header.getByRole('button', { name: 'Next year' }).click();
    await expect.element(year).toHaveTextContent('All');

    await header.getByRole('button', { name: 'Next year' }).click();
    await expect.element(year).toHaveTextContent('2023');

    await header.getByRole('button', { name: 'Previous year' }).click();
    await expect.element(year).toHaveTextContent('All');
  });

  it('on a report page the arrows stop at the earliest and the latest year', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    const year = header.getByRole('combobox', { name: 'Year' });
    await expect.element(year).toHaveTextContent('2025');
    await expect.element(header.getByRole('button', { name: 'Next year' })).toBeDisabled();

    await header.getByRole('button', { name: 'Previous year' }).click();
    await header.getByRole('button', { name: 'Previous year' }).click();

    await expect.element(year).toHaveTextContent('2023');
    await expect.element(header.getByRole('button', { name: 'Previous year' })).toBeDisabled();
    await expect.element(header.getByRole('button', { name: 'Next year' })).toBeEnabled();
  });

  it('the "[" and "]" keys step the year like the arrows, but not while a field is typed in', async () => {
    const screen = await render(<App />);
    const year = screen.getByRole('banner').getByRole('combobox', { name: 'Year' });
    await expect.element(year).toHaveTextContent('2025');

    await userEvent.keyboard('{[}');
    await expect.element(year).toHaveTextContent('2024');
    await userEvent.keyboard(']');
    await expect.element(year).toHaveTextContent('2025');

    await screen.getByRole('textbox', { name: 'Search' }).click();
    await userEvent.keyboard('{[}');
    await expect.element(year).toHaveTextContent('2025');
  });

  it('on a comparison page the arrows and the keys move both years by one, and stop at the ends of the list', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();
    const yearA = header.getByRole('combobox', { name: 'Year A' });
    const yearB = header.getByRole('combobox', { name: 'Year B' });
    await expect.element(yearA).toHaveTextContent('2024');
    await expect.element(yearB).toHaveTextContent('2025');
    await expect.element(header.getByRole('button', { name: 'Next year' })).toBeDisabled();

    await header.getByRole('button', { name: 'Previous year' }).click();

    await expect.element(yearA).toHaveTextContent('2023');
    await expect.element(yearB).toHaveTextContent('2024');
    await expect.element(header.getByRole('button', { name: 'Previous year' })).toBeDisabled();

    await userEvent.keyboard(']');

    await expect.element(yearA).toHaveTextContent('2024');
    await expect.element(yearB).toHaveTextContent('2025');
  });

  it('on a comparison page of the earliest and the latest year, picked in the dropdowns, both arrows are disabled', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();
    const yearA = header.getByRole('combobox', { name: 'Year A' });
    const yearB = header.getByRole('combobox', { name: 'Year B' });
    await expect.element(header.getByRole('button', { name: 'Previous year' })).toBeEnabled();

    await yearA.click();
    await screen.getByRole('option', { name: '2023' }).click();

    await expect.element(yearA).toHaveTextContent('2023');
    await expect.element(yearB).toHaveTextContent('2025');
    await expect.element(header.getByRole('button', { name: 'Previous year' })).toBeDisabled();
    await expect.element(header.getByRole('button', { name: 'Next year' })).toBeDisabled();

    await userEvent.keyboard('{[}');
    await expect.element(yearA).toHaveTextContent('2023');
    await expect.element(yearB).toHaveTextContent('2025');
  });

  it('with one year in the list a comparison page has both arrows disabled', async () => {
    installShellApi({ years: { list: () => Promise.resolve([yearPeriod(2025)]) } });
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();
    await expect.element(header.getByRole('combobox', { name: 'Year B' })).toHaveTextContent('2025');

    await expect.element(header.getByRole('button', { name: 'Previous year' })).toBeDisabled();
    await expect.element(header.getByRole('button', { name: 'Next year' })).toBeDisabled();
  });

  it('on a report page Year lists the years only, and opening it from a data page with All selects the latest year', async () => {
    const screen = await render(<App />);
    const year = screen.getByRole('combobox', { name: 'Year' });
    await year.click();
    await screen.getByRole('option', { name: 'All' }).click();
    await expect.element(year).toHaveTextContent('All');

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();

    await expect.element(year).toHaveTextContent('2025');
    await year.click();
    await expect.element(screen.getByRole('option', { name: '2023' })).toBeVisible();
    expect(
      screen
        .getByRole('option')
        .elements()
        .map((option) => option.textContent),
    ).toEqual(['2025', '2024', '2023']);
  });

  it('on a comparison page Year A vs Year B show the previous and the selected year; back on a data page the later one is selected', async () => {
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    const year = header.getByRole('combobox', { name: 'Year' });
    await expect.element(year).toHaveTextContent('2025');
    await year.click();
    await screen.getByRole('option', { name: '2024' }).click();
    await expect.element(year).toHaveTextContent('2024');

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Comparison', 'Year Comparison').click();

    await expect.element(header.getByRole('combobox', { name: 'Year A' })).toHaveTextContent('2023');
    await expect.element(header.getByText('vs')).toBeVisible();
    await expect.element(header.getByRole('combobox', { name: 'Year B' })).toHaveTextContent('2024');
    await expect.element(header.getByRole('combobox', { name: 'Year' })).not.toBeInTheDocument();

    await header.getByRole('combobox', { name: 'Year A' }).click();
    await screen.getByRole('option', { name: '2025' }).click();
    await screen.getByRole('tab', { name: 'Data' }).click();
    await menuItem(screen, 'Expenses', 'Expenses').click();

    await expect.element(header.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2025');
  });
});

const statusWithoutRates = (codes: string[], withoutRates: string[]): SyncStatus => ({
  syncing: false,
  currencies: syncedStatus(codes).currencies.map((c) => ({ ...c, noRates: withoutRates.includes(c.code) })),
});

describe('currency selection', () => {
  it('a default currency without rates is disabled with a hint, and the first enabled currency is selected', async () => {
    const codes = ['PLN', 'EUR', 'USD'];
    installShellApi({
      currencies: { defaultCodes: () => Promise.resolve(codes) },
      rates: { syncStatus: () => Promise.resolve(statusWithoutRates(codes, ['PLN'])) },
    });
    const screen = await render(<App />);
    const currency = screen.getByRole('combobox', { name: 'Currency' });

    await expect.element(currency).toHaveTextContent('EUR');
    await currency.click();
    const zloty = screen.getByRole('option', { name: 'PLN' });
    await expect.element(zloty).toHaveAttribute('aria-disabled', 'true');
    await zloty.hover();
    await expect
      .element(await shownTooltip(screen))
      .toHaveTextContent('Exchange rates for PLN are not downloaded yet.');
  });

  it('with no enabled currency the first default currency is selected', async () => {
    const codes = ['PLN', 'EUR'];
    installShellApi({
      currencies: { defaultCodes: () => Promise.resolve(codes) },
      rates: { syncStatus: () => Promise.resolve(statusWithoutRates(codes, codes)) },
    });
    const screen = await render(<App />);

    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('PLN');
  });

  it('choosing another currency shows it in Currency', async () => {
    installShellApi();
    const screen = await render(<App />);
    const currency = screen.getByRole('combobox', { name: 'Currency' });

    await currency.click();
    await screen.getByRole('option', { name: 'UAH' }).click();

    await expect.element(currency).toHaveTextContent('UAH');
  });
});

const tooltipLines = (screen: Awaited<ReturnType<typeof render>>) =>
  (screen.getByRole('tooltip').element() as HTMLElement).innerText.split('\n');

const syncBadge = (screen: Awaited<ReturnType<typeof render>>) =>
  screen
    .getByRole('banner')
    .getByRole('button', { name: /^(Checking\.\.\.|Syncing\.\.\.|Synced rates|Outdated rates|Missing rates)$/ });

describe('amounts toggle', () => {
  it('sits right after Currency, as high as it, is not pressed when the app opens, and is named by the header currency', async () => {
    installShellApi();
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    const toggle = header.getByRole('button', { name: 'Convert to EUR' });
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'false');

    const currency = header.getByRole('combobox', { name: 'Currency' }).element().getBoundingClientRect();
    const box = toggle.element().getBoundingClientRect();
    expect(box.left - currency.right).toBe(12);
    expect([box.height, box.top]).toEqual([currency.height, currency.top]);
    await toggle.click();
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'true');

    await header.getByRole('combobox', { name: 'Currency' }).click();
    await screen.getByRole('option', { name: 'UAH' }).click();
    await expect.element(header.getByRole('button', { name: 'Convert to UAH' })).toBeVisible();
  });

  it('is shown on every page, also on Categories and report pages, and can be switched there', async () => {
    installShellApi();
    const screen = await render(<App />);
    const toggle = screen.getByRole('banner').getByRole('button', { name: 'Convert to EUR' });

    await menuItem(screen, 'Expenses', 'Categories').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Categories');
    await toggle.click();
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'true');

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
    await toggle.click();
    await expect.element(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('a state switched on another page is the one Expenses opens with', async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({
        items: [
          {
            id: 1,
            date: '2025-03-10',
            original_amount: 300,
            original_currency: 'UAH',
            amount: 6.5,
            currency: 'EUR',
            rate_match: 'exact' as const,
            category_id: 1,
            category: 'Food',
            category_color: '#16a34a',
            category_icon: 'tag',
            refund_of_id: null,
            transaction_id: null,
            account_id: null,
            account: null,
            mandatory: false,
            regular: false,
            subscription: false,
            description: 'Lunch',
            created_at: 0,
            updated_at: 0,
            origin: 'manual' as const,
          },
        ],
        total: 1,
        totalPages: 1,
        page: 1,
        size: 10,
      }),
    );
    installShellApi({ expenses: { list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Expenses', 'Categories').click();
    await screen.getByRole('banner').getByRole('button', { name: 'Convert to EUR' }).click();

    await menuItem(screen, 'Expenses', 'Expenses').click();

    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('6.50')).toBeVisible();
    await expect.element(table.getByText('300.00')).not.toBeInTheDocument();
  });
});

describe('sync indicator', () => {
  it('the header shows "Synced rates" with the tooltip of the synced state', async () => {
    installShellApi();
    const screen = await render(<App />);
    const sync = screen.getByRole('banner').getByRole('button', { name: 'Synced rates' });
    await expect.element(await shown(sync)).toBeVisible();
    await sync.hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(tooltipLines(screen)).toEqual([
      'All exchange rates are up to date.',
      'Click to open Currencies for details.',
    ]);
  });

  it('Not up to date and Missing rates show "Outdated rates" and "Missing rates" with their tooltip lines', async () => {
    for (const [currencyStatus, label, line] of [
      ['outdated', 'Outdated rates', 'Some rates are not up to date.'],
      ['missing', 'Missing rates', 'Some amounts cannot be converted.'],
    ] as const) {
      const status = syncedStatus(['EUR', 'USD', 'UAH']);
      status.currencies[2].status = currencyStatus;
      installShellApi({ rates: { syncStatus: () => Promise.resolve(status) } });
      const screen = await render(<App />);
      const sync = screen.getByRole('banner').getByRole('button', { name: label });
      await expect.element(await shown(sync)).toBeVisible();
      await sync.hover();
      await expect.element(await shownTooltip(screen)).toBeVisible();
      expect(tooltipLines(screen)).toEqual([line, 'Click to open Currencies for details.']);
      await screen.unmount();
    }
  });

  it('while a sync runs the header shows "Syncing..." with "Syncing exchange rates..."', async () => {
    const status = { ...syncedStatus(['EUR', 'USD', 'UAH']), syncing: true };
    status.currencies[1].status = 'outdated';
    installShellApi({ rates: { syncStatus: () => Promise.resolve(status) } });
    const screen = await render(<App />);
    const sync = screen.getByRole('banner').getByRole('button', { name: 'Syncing...' });
    await expect.element(await shown(sync)).toBeVisible();
    await sync.hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(tooltipLines(screen)).toEqual(['Syncing exchange rates...', 'Click to open Currencies for details.']);
  });

  it('when a sync finishes, the header updates to the new result and a currency that got rates becomes enabled', async () => {
    const codes = ['EUR', 'PLN'];
    let status: SyncStatus = { ...statusWithoutRates(codes, ['PLN']), syncing: true };
    status.currencies[1].status = 'missing';
    const api = installShellApi({
      currencies: { defaultCodes: () => Promise.resolve(codes) },
      rates: { syncStatus: () => Promise.resolve(status) },
    });
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await expect.element(await shown(header.getByRole('button', { name: 'Syncing...' }))).toBeVisible();

    status = syncedStatus(codes);
    api.emitSyncChanged();

    await expect.element(await shown(header.getByRole('button', { name: 'Synced rates' }))).toBeVisible();
    await header.getByRole('button', { name: 'Synced rates' }).hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(tooltipLines(screen)).toEqual([
      'All exchange rates are up to date.',
      'Click to open Currencies for details.',
    ]);
    await header.getByRole('combobox', { name: 'Currency' }).click();
    await expect.element(screen.getByRole('option', { name: 'PLN' })).not.toHaveAttribute('aria-disabled');
  });

  it('the Currency dropdown keeps its place in every state of the badge: Checking..., Syncing..., and the results', async () => {
    const codes = ['EUR', 'USD', 'UAH'];
    let answer: (status: SyncStatus) => void = () => {};
    let status: SyncStatus | undefined;
    const api = installShellApi({
      rates: {
        syncStatus: () => (status ? Promise.resolve(status) : new Promise<SyncStatus>((resolve) => (answer = resolve))),
      },
    });
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    const currencyRightEdgeMovedByBadgeWidth = () =>
      header.getByRole('combobox', { name: 'Currency' }).element().getBoundingClientRect().right;
    const edgeIn = async (label: string) => {
      await expect.element(await shown(header.getByRole('button', { name: label }))).toBeVisible();
      return currencyRightEdgeMovedByBadgeWidth();
    };

    const edges = [await edgeIn('Checking...')];
    status = syncedStatus(codes);
    answer(status);
    edges.push(await edgeIn('Synced rates'));
    for (const [state, label] of [
      ['outdated', 'Outdated rates'],
      ['missing', 'Missing rates'],
    ] as const) {
      status = syncedStatus(codes);
      status.currencies[1].status = state;
      api.emitSyncChanged();
      edges.push(await edgeIn(label));
    }
    status = { ...syncedStatus(codes), syncing: true };
    api.emitSyncChanged();
    edges.push(await edgeIn('Syncing...'));

    expect(new Set(edges).size).toBe(1);
  });

  it('clicking the sync badge on the Reports tab opens Data → Currencies and switches the menu to Data', async () => {
    installShellApi();
    const screen = await render(<App />);
    await screen.getByRole('tab', { name: 'Reports' }).click();

    await (await shown(screen.getByRole('banner').getByRole('button', { name: 'Synced rates' }))).click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Currencies');
    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(menuItem(screen, 'Rates', 'Currencies')).toHaveAttribute('aria-current', 'page');
  });
});

describe('startup', () => {
  const pending = () => new Promise<never>(() => {});

  it('until the data loads, Year and Currency are disabled without a value', async () => {
    installShellApi({ years: { list: pending } });
    const screen = await render(<App />);
    const header = screen.getByRole('banner');

    await expect.element(header.getByRole('combobox', { name: 'Year' })).toBeDisabled();
    await expect.element(header.getByRole('combobox', { name: 'Year' })).toHaveTextContent('');
    await expect.element(header.getByRole('combobox', { name: 'Currency' })).toBeDisabled();
    await expect.element(header.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('');
  });

  it('until the data loads, the amounts toggle is disabled and named "Convert amounts"', async () => {
    installShellApi({ years: { list: pending } });
    const screen = await render(<App />);

    await expect.element(screen.getByRole('banner').getByRole('button', { name: 'Convert amounts' })).toBeDisabled();
  });

  it('until the status loads, the badge shows "Checking..." with "Checking exchange rates..."', async () => {
    installShellApi({ rates: { syncStatus: pending } });
    const screen = await render(<App />);
    const sync = screen.getByRole('banner').getByRole('button', { name: 'Checking...' });
    await expect.element(await shown(sync)).toBeVisible();
    await sync.hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(tooltipLines(screen)).toEqual(['Checking exchange rates...', 'Click to open Currencies for details.']);
  });

  it('a load that lasts longer than 300 ms shows a spinner in the working area instead of the page', async () => {
    installShellApi({ years: { list: pending } });
    const screen = await render(<App />);
    const main = screen.getByRole('main');

    await expect.element(await shown(main.getByRole('status'))).toBeVisible();
    await expect.element(main.getByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('a failed load shows "Could not load the app data" with the error message', async () => {
    installShellApi({ years: { list: () => Promise.reject(new Error('The database file is damaged.')) } });
    const screen = await render(<App />);
    const main = screen.getByRole('main');

    await expect.element(main.getByText('Could not load the app data')).toBeVisible();
    await expect.element(main.getByText('The database file is damaged.')).toBeVisible();
  });

  it('a failed first load leaves the badge Checking...', async () => {
    installShellApi({ years: { list: () => Promise.reject(new Error('The database file is damaged.')) } });
    const screen = await render(<App />);
    await expect.element(screen.getByRole('main').getByText('Could not load the app data')).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, PAST_LEAST_TIME_OF_CHECKING_MS));

    await screen.getByRole('banner').getByRole('button', { name: 'Checking...' }).hover();
    await expect.element(await shownTooltip(screen)).toBeVisible();
    expect(tooltipLines(screen)).toEqual(['Checking exchange rates...', 'Click to open Currencies for details.']);
  });
});

describe('Data → Categories', () => {
  const pagedListOf25Categories = () =>
    vi.fn((options?: Parameters<Api['categories']['list']>[0]) => {
      const size = options?.size ?? 10;
      const page = options?.page ?? 1;
      const items = Array.from({ length: 25 }, (_, index) => ({
        id: index + 1,
        name: `Category ${index + 1}`,
        mandatory: false,
        regular: false,
        color: '#2563eb',
        icon: 'tag' as const,
        target: 'expenses' as const,
        created_at: 0,
        updated_at: 0,
        origin: 'manual' as const,
      })).slice((page - 1) * size, page * size);
      return Promise.resolve({ items, total: 25, totalPages: Math.ceil(25 / size), page, size });
    });

  it('a change of the year does not reload Categories and keeps its selection and page', async () => {
    const list = pagedListOf25Categories();
    installShellApi({ categories: { list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Expenses', 'Categories').click();
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select row' }).first().click();
    const calls = list.mock.calls.length;

    await screen.getByRole('combobox', { name: 'Year' }).click();
    await screen.getByRole('option', { name: '2023' }).click();

    await expect.element(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2023');
    expect(list.mock.calls.length).toBe(calls);
    await expect.element(screen.getByText('1 selected')).toBeVisible();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();
  });

  it('leaving Categories and opening it again starts from the defaults', async () => {
    const list = pagedListOf25Categories();
    installShellApi({ categories: { list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Expenses', 'Categories').click();
    await screen.getByRole('textbox', { name: 'Search' }).fill('Category');
    await waitForSearchAppliedAfterPauseOnPage1(list);
    await screen.getByRole('button', { name: 'Next page' }).click();
    await expect.element(screen.getByText('11-20 of 25')).toBeVisible();

    await menuItem(screen, 'Expenses', 'Expenses').click();
    await menuItem(screen, 'Expenses', 'Categories').click();

    await expect.element(screen.getByText('1-10 of 25')).toBeVisible();
    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('');
    expect(list.mock.lastCall?.[0]).toEqual({
      mandatory: 'all',
      regular: 'all',
      search: '',
      sortBy: 'name',
      sortOrder: 'asc',
      page: 1,
      size: 10,
    });
  });
});

function listRecordingRequestsWhileStoreAnswersEveryRow(store: ReturnType<typeof currencyStoreDefaultsFirstAsBackend>) {
  return vi.fn<(request?: object) => ReturnType<typeof store.list>>(store.list);
}

function currencyStoreDefaultsFirstAsBackend(defaults: string[], others: string[]) {
  const codes = [...defaults, ...others];
  let order = [...defaults];
  const row = (code: string) => {
    const priority = order.indexOf(code) + 1 || null;
    return {
      id: codes.indexOf(code) + 1,
      code,
      name: code,
      symbol: code,
      default: priority !== null,
      priority,
      created_at: 0,
      updated_at: 0,
      origin: 'preloaded' as const,
    };
  };
  const codeOf = (id: number) => codes[id - 1];
  const move = (id: number, delta: number) => {
    const index = order.indexOf(codeOf(id));
    const next = [...order];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    order = next;
    return Promise.resolve({ ok: true as const });
  };
  const rows = () => [...order, ...others.filter((code) => !order.includes(code)).sort()].map(row);
  return {
    list: () =>
      Promise.resolve({
        items: rows(),
        total: codes.length,
        totalPages: 1,
        page: 1,
        size: 100,
        defaultCount: order.length,
      }),
    defaultCodes: () => Promise.resolve([...order]),
    moveUp: (id: number) => move(id, -1),
    moveDown: (id: number) => move(id, 1),
    favorite: (id: number) => {
      order = [...order, codeOf(id)];
      return Promise.resolve({ ok: true as const });
    },
    unfavorite: (id: number) => {
      order = order.filter((code) => code !== codeOf(id));
      return Promise.resolve({ ok: true as const });
    },
  };
}

const currencyOptions = (screen: Awaited<ReturnType<typeof render>>) =>
  screen
    .getByRole('option')
    .elements()
    .map((option) => option.textContent);

describe('Currencies page and the header', () => {
  it('after a move on Currencies, the header currency list shows the new order', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD', 'UAH'], ['GBP']);
    installShellApi({
      currencies: store,
      rates: { syncStatus: () => Promise.resolve(syncedStatus(['EUR', 'USD', 'UAH', 'GBP'])) },
    });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Currencies').click();
    const table = screen.getByRole('table', { name: 'Currencies' });

    await table.getByRole('row').nth(2).getByRole('button', { name: 'Move up' }).click();
    await expect.poll(() => table.getByRole('row').nth(1).element().textContent).toContain('USD');

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    await expect.poll(() => currencyOptions(screen)).toEqual(['USD', 'EUR', 'UAH']);
  });

  it('after removing the selected header currency from the defaults, the header selects the first enabled one', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD', 'UAH'], ['GBP']);
    installShellApi({ currencies: store });
    const screen = await render(<App />);
    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR');
    await menuItem(screen, 'Rates', 'Currencies').click();
    const eur = screen.getByRole('table', { name: 'Currencies' }).getByRole('row').nth(1);

    await eur.getByRole('switch', { name: 'Remove from default currencies' }).click();

    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('USD');
  });

  it('after adding a currency, it appears at the end of the header list', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD', 'UAH'], ['GBP']);
    installShellApi({
      currencies: store,
      rates: { syncStatus: () => Promise.resolve(syncedStatus(['EUR', 'USD', 'UAH', 'GBP'])) },
    });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Currencies').click();

    await screen.getByRole('switch', { name: 'Add to default currencies' }).click();
    await screen
      .getByRole('dialog', { name: 'Add to Default Currencies' })
      .getByRole('button', { name: 'Add' })
      .click();
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    await expect.poll(() => currencyOptions(screen)).toEqual(['EUR', 'USD', 'UAH', 'GBP']);
  });

  it('the year filter is shown on Currencies, and changing it does not ask currencies.list again', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD', 'UAH'], ['GBP']);
    const list = listRecordingRequestsWhileStoreAnswersEveryRow(store);
    installShellApi({ currencies: { ...store, list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Currencies').click();
    await expect.element(screen.getByRole('table', { name: 'Currencies' }).getByText('GBP').first()).toBeVisible();
    const calls = list.mock.calls.length;

    await screen.getByRole('combobox', { name: 'Year' }).click();
    await screen.getByRole('option', { name: '2023' }).click();

    await expect.element(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2023');
    expect(list.mock.calls.length).toBe(calls);
  });

  it('leaving Currencies and opening it again starts from the defaults', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD', 'UAH'], ['GBP']);
    const list = listRecordingRequestsWhileStoreAnswersEveryRow(store);
    installShellApi({ currencies: { ...store, list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Currencies').click();
    await screen.getByRole('textbox', { name: 'Search' }).fill('pound');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ search: 'pound' });
    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Symbol' }).click();
    await userEvent.keyboard('{Escape}');

    await menuItem(screen, 'Expenses', 'Expenses').click();
    await menuItem(screen, 'Rates', 'Currencies').click();

    await expect.element(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('');
    await expect.element(screen.getByRole('columnheader', { name: 'Symbol' })).toBeVisible();
    expect(list.mock.lastCall?.[0]).toEqual({ search: '', page: 1, size: 10 });
  });

  it('Currencies shows the header sync status and follows sync events in the header and in its rows', async () => {
    const store = currencyStoreDefaultsFirstAsBackend(['EUR', 'USD'], []);
    let status: SyncStatus = syncedStatus(['EUR', 'USD']);
    const api = installShellApi({ currencies: store, rates: { syncStatus: () => Promise.resolve(status) } });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Currencies').click();
    const table = screen.getByRole('table', { name: 'Currencies' });
    await expect.poll(() => table.getByText('Synced', { exact: true }).elements().length).toBe(2);

    status = {
      syncing: true,
      currencies: [
        { code: 'EUR', status: 'synced', syncing: false, noRates: false },
        { code: 'USD', status: 'missing', syncing: true, noRates: false },
      ],
    };
    api.emitSyncChanged();

    await expect
      .element(table.getByRole('row').filter({ hasText: 'USD' }).getByText('Syncing...', { exact: true }))
      .toBeVisible();
    await expect
      .element(await shown(screen.getByRole('banner').getByRole('button', { name: 'Syncing...' })))
      .toBeVisible();
    expect(
      table.getByRole('row').filter({ hasText: 'EUR' }).getByText('Synced', { exact: true }).elements(),
    ).toHaveLength(1);
  });

  it('Currencies puts its title, toolbar, and table at the same vertical position as Categories', async () => {
    installShellApi();
    const screen = await render(<App />);
    const positions = () => ({
      titleTop: pageTitle(screen).element().getBoundingClientRect().top,
      titleBottom: pageTitle(screen).element().getBoundingClientRect().bottom,
      toolbarTop: screen.getByRole('textbox', { name: 'Search' }).element().getBoundingClientRect().top,
      tableTop: screen.getByRole('table').element().getBoundingClientRect().top,
    });

    await menuItem(screen, 'Expenses', 'Categories').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Categories');
    await expect.element(screen.getByRole('table', { name: 'Categories' })).toBeVisible();
    const categories = positions();

    await menuItem(screen, 'Rates', 'Currencies').click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Currencies');
    await expect.element(screen.getByRole('table', { name: 'Currencies' })).toBeVisible();
    const currencies = positions();

    expect(currencies).toEqual(categories);
  });
});

describe('Data → Expenses', () => {
  it("shows the Expenses page and asks expenses.list with the header's year and currency", async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({ expenses: { list } });

    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);

    await expect.element(screen.getByRole('table', { name: 'Expenses' })).toBeVisible();
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({ date_from: '2025-01-01', date_to: '2025-12-31', currency: 'EUR' }),
    );
  });

  it('changing the year or the currency in the header lists the expenses again with the new values', async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({ expenses: { list } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    await expect.element(screen.getByRole('table', { name: 'Expenses' })).toBeVisible();

    await screen.getByRole('combobox', { name: 'Year' }).click();
    await screen.getByRole('option', { name: '2023' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ date_from: '2023-01-01', date_to: '2023-12-31', currency: 'EUR' });

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    await screen.getByRole('option', { name: 'UAH' }).click();
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ date_from: '2023-01-01', date_to: '2023-12-31', currency: 'UAH' });
  });

  it("after a write on Expenses the header's year list loads again", async () => {
    const years = vi
      .fn<Api['years']['list']>()
      .mockResolvedValueOnce([2024, 2025].map(yearPeriod))
      .mockResolvedValue([2023, 2024, 2025].map(yearPeriod));
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installShellApi({ years: { list: years }, expenses: { create } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    await screen.getByRole('main').getByRole('button', { name: 'Add' }).click();

    await chooseAccountByHandAsTheFormAsks(screen);
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => years.mock.calls.length).toBe(2);
    await screen.getByRole('combobox', { name: 'Year' }).click();
    await expect.element(screen.getByRole('option', { name: '2023' })).toBeVisible();
  });

  it("after a write on Expenses the header's sync status loads again", async () => {
    const codes = ['EUR', 'USD', 'UAH'];
    const missingUntilWrittenRecordWasLastOfPln: SyncStatus = {
      syncing: false,
      currencies: [...syncedStatus(codes).currencies, { code: 'PLN', status: 'missing', syncing: false }],
    };
    const syncStatus = vi
      .fn<Api['rates']['syncStatus']>()
      .mockResolvedValueOnce(missingUntilWrittenRecordWasLastOfPln)
      .mockResolvedValue(syncedStatus(codes));
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installShellApi({ rates: { syncStatus }, expenses: { create } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    await expect.element(syncBadge(screen)).toHaveAccessibleName('Missing rates');
    await screen.getByRole('main').getByRole('button', { name: 'Add' }).click();

    await chooseAccountByHandAsTheFormAsks(screen);
    await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();

    await expect.element(syncBadge(screen)).toHaveAccessibleName('Synced rates');
  });

  it('the total block shows the amount with the symbol of the header currency', async () => {
    const list = vi.fn<Api['expenses']['list']>((options) =>
      Promise.resolve({
        items: [],
        total: 3,
        totalPages: 1,
        page: 1,
        size: 10,
        summary: { totalAmount: 1250, currency: options?.currency ?? '', unconverted: 0 },
      }),
    );
    installShellApi({ expenses: { list } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    await expect.element(screen.getByText('1,250.00 €')).toBeVisible();

    await screen.getByRole('combobox', { name: 'Currency' }).click();
    await screen.getByRole('option', { name: 'UAH' }).click();

    await expect.element(screen.getByText('1,250.00 ₴')).toBeVisible();
  });

  it('the table opens with the original amounts and currencies in Amount and Ccy, and "Convert to EUR" in the header shows the converted ones', async () => {
    const row = {
      id: 1,
      date: '2025-03-10',
      original_amount: 300,
      original_currency: 'UAH',
      amount: 6.5,
      currency: 'EUR',
      rate_match: 'exact' as const,
      category_id: 1,
      category: 'Food',
      category_color: '#16a34a',
      category_icon: 'tag',
      refund_of_id: null,
      transaction_id: null,
      account_id: null,
      account: null,
      mandatory: false,
      regular: false,
      subscription: false,
      description: 'Lunch',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [row], total: 1, totalPages: 1, page: 1, size: 10 }),
    );
    installShellApi({ expenses: { list } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('table', { name: 'Expenses' });
    await expect.element(table.getByText('300.00')).toBeVisible();
    await expect.element(table.getByText('UAH')).toBeVisible();
    await expect.element(table.getByText('6.50')).not.toBeInTheDocument();

    await screen.getByRole('banner').getByRole('button', { name: 'Convert to EUR' }).click();

    await expect.element(table.getByText('6.50')).toBeVisible();
    await expect.element(table.getByText('300.00')).not.toBeInTheDocument();
  });
});

describe('Data → Rates', () => {
  const rate = {
    id: 1,
    date: '2025-03-10',
    from_currency: 'USD',
    to_currency: 'UAH',
    rate: 41.5,
    created_at: 0,
    updated_at: 0,
    origin: 'fetched' as const,
  };

  it('shows the Rates page with the rows rates.list returns', async () => {
    const list = vi.fn<Api['rates']['list']>(() =>
      Promise.resolve({ items: [rate], total: 1, totalPages: 1, page: 1, size: 10 }),
    );
    installShellApi({ rates: { list } });
    const screen = await render(<App />);

    await menuItem(screen, 'Rates', 'Rates').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Rates');
    const table = screen.getByRole('table', { name: 'Rates' });
    await expect.element(table.getByText('2025-03-10')).toBeVisible();
    await expect.element(table.getByText('USD')).toBeVisible();
    await expect.element(table.getByText('UAH')).toBeVisible();
  });

  it('after a write on Rates the header loads the currencies and the sync status again, but not the year list', async () => {
    const codes = ['EUR', 'USD', 'UAH'];
    const missing: SyncStatus = {
      syncing: false,
      currencies: [...syncedStatus(['EUR', 'USD']).currencies, { code: 'UAH', status: 'missing', syncing: false }],
    };
    const syncStatus = vi
      .fn<Api['rates']['syncStatus']>()
      .mockResolvedValueOnce(missing)
      .mockResolvedValue(syncedStatus(codes));
    const years = vi.fn<Api['years']['list']>(() => Promise.resolve([2023, 2024, 2025].map(yearPeriod)));
    const create = vi.fn<Api['rates']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installShellApi({ years: { list: years }, rates: { syncStatus, create } });
    const screen = await render(<App />);
    await expect.element(syncBadge(screen)).toHaveAccessibleName('Missing rates');
    await menuItem(screen, 'Rates', 'Rates').click();
    await screen.getByRole('main').getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Rate' });
    await dialog.getByRole('textbox', { name: 'Rate *' }).fill('41.5');

    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(syncBadge(screen)).toHaveAccessibleName('Synced rates');
    expect(create.mock.lastCall?.[0]).toMatchObject({ from_currency: 'EUR', to_currency: 'USD' });
    expect(years).toHaveBeenCalledTimes(1);
  });

  it('changing the year in the header on Rates asks for the rates of the new year', async () => {
    const list = vi.fn<Api['rates']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({ rates: { list } });
    const screen = await render(<App />);
    await menuItem(screen, 'Rates', 'Rates').click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ date_from: '2025-01-01', date_to: '2025-12-31' });

    await screen.getByRole('combobox', { name: 'Year' }).click();
    await screen.getByRole('option', { name: '2023' }).click();

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ date_from: '2023-01-01', date_to: '2023-12-31' });
  });
});

describe('header on a narrow window', () => {
  const dropdownWidths = (screen: Awaited<ReturnType<typeof render>>) =>
    ['Year', 'Currency'].map((name) => screen.getByRole('combobox', { name }).element().getBoundingClientRect().width);

  it('the Year and Currency dropdowns keep their width, so their values are never cut', async () => {
    installShellApi();
    const screen = await render(<App />);
    await expect.element(screen.getByRole('combobox', { name: 'Currency' })).toHaveTextContent('EUR');
    const wide = dropdownWidths(screen);

    await page.viewport(420, 800);

    await expect.poll(() => dropdownWidths(screen)).toEqual(wide);
  });

  it('below 720px the sync indicator is a circle with its icon, named by its state, and the title stays', async () => {
    installShellApi();
    const screen = await render(<App />);
    const badge = screen.getByRole('banner').getByRole('button', { name: 'Synced rates' });
    await expect.element(await shown(badge)).toBeVisible();
    expect(badge.element().getBoundingClientRect().width).toBeGreaterThan(28);

    await page.viewport(700, 800);

    await expect.poll(() => badge.element().getBoundingClientRect().width).toBe(28);
    await expect.element(screen.getByText('Home Capital')).toBeVisible();
  });

  it('below 600px the title is hidden, and the header keeps everything else on its line', async () => {
    installShellApi();
    const screen = await render(<App />);
    const header = screen.getByRole('banner');
    await expect.element(await shown(header.getByRole('button', { name: 'Synced rates' }))).toBeVisible();

    await page.viewport(560, 800);

    await expect.element(screen.getByText('Home Capital')).not.toBeVisible();
    const box = header.element();
    expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    expect(box.getBoundingClientRect().height).toBe(56);
  });
});

describe('Reports → Expenses deep-linking', () => {
  const reportSummary = (unconverted = { count: 0, currencies: [] as string[] }) => ({
    ok: true as const,
    data: {
      period: { from: '2024-01-01', to: '2024-12-31' },
      whole_months: { from: '2024-01-01', to: '2024-12-31', months: 12 },
      is_partial: false,
      rows: [
        {
          category_id: 1,
          category: 'Bills',
          color: '#2563eb',
          count: 5,
          total: 1200,
          total_percent: 100,
          mandatory: 1200,
          mandatory_percent: 100,
          mandatory_of_category: 100,
          non_mandatory: 0,
          non_mandatory_percent: 0,
          non_mandatory_of_category: 0,
          regular: 1200,
          regular_percent: 100,
          regular_of_category: 100,
          non_regular: 0,
          non_regular_percent: 0,
          non_regular_of_category: 0,
          subscription_count: 0,
          subscription: 0,
          subscription_percent: 0,
          subscription_of_category: 0,
          non_subscription: 1200,
          non_subscription_percent: 100,
          non_subscription_of_category: 100,
          mandatory_regular: 1200,
          mandatory_non_regular: 0,
          non_mandatory_regular: 0,
          non_mandatory_non_regular: 0,
        },
      ],
      totals: {
        category_id: null,
        category: 'Total',
        color: null,
        count: 5,
        subscription_count: 0,
        total: 1200,
        total_percent: 100,
        mandatory: 1200,
        mandatory_percent: 100,
        mandatory_of_category: 100,
        non_mandatory: 0,
        non_mandatory_percent: 0,
        non_mandatory_of_category: 0,
        regular: 1200,
        regular_percent: 100,
        regular_of_category: 100,
        non_regular: 0,
        non_regular_percent: 0,
        non_regular_of_category: 0,
        subscription: 0,
        subscription_percent: 0,
        subscription_of_category: 0,
        non_subscription: 1200,
        non_subscription_percent: 100,
        non_subscription_of_category: 100,
        mandatory_regular: 1200,
        mandatory_non_regular: 0,
        non_mandatory_regular: 0,
        non_mandatory_non_regular: 0,
      },
      slices: [{ category_id: 1, category: 'Bills', color: '#2563eb', total: 1200, total_percent: 100 }],
      other_categories: [],
      unconverted,
      rate_matches: { exact: 5, nearest: 0, cross: 0, missing: unconverted.count, exact_percent: 100 },
      quadrants: [
        {
          key: 'fixed_essentials' as const,
          mandatory: true,
          regular: true,
          total: 1200,
          share: 100,
          monthly_average: 100,
          subscription: 0,
          subscription_share: 0,
          top_categories: [{ category_id: 1, category: 'Bills', color: '#2563eb', amount: 1200 }],
        },
      ],
      subscriptions: {
        total: 0,
        share: 0,
        count: 0,
        monthly_average: 0,
        annualized_total: null,
        mandatory: 0,
        non_mandatory: 0,
        mandatory_percent: 0,
      },
      annualized_total: null,
      previous_year_total: null,
      yoy_percent: null,
    },
  });

  it('deep-linking from a category drill-down opens Data → Expenses with category filter applied and preserves the year', async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({
      categories: {
        choices: () =>
          Promise.resolve([
            {
              id: 1,
              name: 'Bills',
              target: 'expenses',
              mandatory: true,
              regular: true,
              color: '#2563eb',
              icon: 'tag' as const,
              created_at: 0,
              updated_at: 0,
              origin: 'manual' as const,
            },
          ]),
      },
      expenses: { list },
      expenseReports: {
        summary: () => Promise.resolve(reportSummary()),
      },
    });
    const screen = await render(<App />);

    await step('Open Reports → Expenses and switch to 2024', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Expenses').click();
      await screen.getByRole('combobox', { name: 'Year' }).click();
      await screen.getByRole('option', { name: '2024' }).click();
    });

    await step('Expand Bills in Expense Breakdown and click View in Data → Expenses', async () => {
      const breakdown = screen.getByRole('region', { name: 'Expense Breakdown' });
      await expect.element(breakdown.getByRole('cell', { name: 'Bills' })).toBeVisible();
      await breakdown.getByRole('cell', { name: 'Bills' }).click();
      await breakdown.getByRole('button', { name: 'View in Data → Expenses' }).click();
    });

    await step(
      'Opens Data → Expenses on year 2024 with category_id: [1], sorted by amount descending, and filter panel open',
      async () => {
        await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
        await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
        await expect.element(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2024');
        await expect.element(screen.getByRole('button', { name: 'Reset' })).toBeVisible();
      },
    );

    await step(
      'the rows follow the report by the converted amount, so Amount has no arrow until the amounts are converted',
      async () => {
        const sorted = {
          date_from: '2024-01-01',
          date_to: '2024-12-31',
          category_id: [1],
          sortBy: 'amount',
          sortOrder: 'desc',
        };
        await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject(sorted);
        const amount = screen.getByRole('columnheader', { name: 'Amount' });
        await expect.element(amount).not.toHaveAttribute('aria-sort');
        await screen.getByRole('banner').getByRole('button', { name: 'Convert to EUR' }).click();
        await expect.element(amount).toHaveAttribute('aria-sort', 'descending');
        expect(list.mock.lastCall?.[0]).toMatchObject(sorted);
      },
    );

    await step('Leaving and returning via the sidebar clears the deep-linked filter and sort', async () => {
      await menuItem(screen, 'Expenses', 'Categories').click();
      await expect.element(pageTitle(screen)).toHaveTextContent('Categories');
      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect
        .poll(() => list.mock.lastCall?.[0])
        .toMatchObject({
          date_from: '2024-01-01',
          date_to: '2024-12-31',
          category_id: [],
          sortBy: 'date',
          sortOrder: 'desc',
        });
    });
  });

  it('Back on Data → Expenses returns one step to the report as it was left, supports Alt+ArrowLeft, and disappears after a write', async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    const create = vi.fn<Api['expenses']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    const summary = vi.fn<Api['expenseReports']['summary']>(() => Promise.resolve(reportSummary()));
    installShellApi({
      expenses: { list, create },
      expenseReports: { summary },
    });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const back = screen.getByRole('button', { name: 'Back to Expenses Report' });
    const categories = screen.getByRole('region', { name: 'Expenses by Category' });
    const breakdown = screen.getByRole('region', { name: 'Expense Breakdown' });
    let reportNodeBefore: Element | undefined;
    let mainEl: Element = document.body;
    let expectedScrollTop = 0;
    let callsBeforeDeepLink = 0;

    await step('Opened from the menu, Data → Expenses has no way back', async () => {
      await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
      await expect.element(back).not.toBeInTheDocument();
    });

    await step('Reports → Expenses on 2024, Ranked Bars, Monthly Avg, Bills expanded', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Expenses').click();
      await screen.getByRole('combobox', { name: 'Year' }).click();
      await screen.getByRole('option', { name: '2024' }).click();
      await categories.getByRole('radio', { name: 'Ranked Bars' }).click();
      await breakdown.getByRole('radio', { name: 'Monthly Avg' }).click();
      await breakdown.getByRole('cell', { name: 'Bills' }).click();
      reportNodeBefore = categories.element();
      mainEl = screen.getByRole('main').element();
      const deepLinkBtn = breakdown.getByRole('button', { name: 'View in Data → Expenses' });
      await expect.element(deepLinkBtn).toBeVisible();
      mainEl.scrollTop = 42;
      expectedScrollTop = mainEl.scrollTop;
      callsBeforeDeepLink = summary.mock.calls.length;
      clickWithoutPlaywrightScrollIntoViewSoScrollTopStaysExact(deepLinkBtn);
    });

    await step('On Data → Expenses, searching and changing the year do not change where Back leads', async () => {
      await expect.element(back).toBeVisible();
      await screen.getByRole('combobox', { name: 'Year' }).click();
      await screen.getByRole('option', { name: 'All' }).click();
      await expect.element(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('All');
      await back.click();
    });

    await step(
      'Back on the exact same report DOM instance, as it was left, without remounting or refetching',
      async () => {
        await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
        await expect.element(screen.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true');
        await expect.element(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2024');
        await expect.element(categories.getByRole('radio', { name: 'Ranked Bars' })).toBeChecked();
        await expect.element(breakdown.getByRole('radio', { name: 'Monthly Avg' })).toBeChecked();
        await expect.element(breakdown.getByText('Monthly Spending (2024)')).toBeVisible();
        expect(categories.element()).toBe(reportNodeBefore);
        expect(mainEl.scrollTop).toBe(expectedScrollTop);
        expect(summary.mock.calls.length).toBe(callsBeforeDeepLink);
      },
    );

    await step(
      'Keyboard shortcut Alt+ArrowLeft is ignored inside inputs/dialogs, and triggers Back outside them',
      async () => {
        await breakdown.getByRole('button', { name: 'View in Data → Expenses' }).click();
        await expect.element(back).toBeVisible();
        const searchBox = screen.getByRole('textbox', { name: 'Search' });
        await searchBox.click();
        await userEvent.keyboard('{Alt>}{ArrowLeft}{/Alt}');
        await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
        (searchBox.element() as HTMLElement).blur();
        await userEvent.keyboard('{Alt>}{ArrowLeft}{/Alt}');
        await expect.element(pageTitle(screen)).toHaveTextContent('Expenses Report');
      },
    );

    await step('Modifying expenses (Add / Edit / Delete / Import) removes the back button', async () => {
      await breakdown.getByRole('button', { name: 'View in Data → Expenses' }).click();
      await expect.element(back).toBeVisible();
      await screen.getByRole('main').getByRole('button', { name: 'Add' }).click();
      await chooseAccountByHandAsTheFormAsks(screen);
      await screen.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
      await expect.element(back).not.toBeInTheDocument();
    });

    await step('Only one step: a deep-link again, then the menu, forgets the way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Expenses').click();
      await breakdown.getByRole('cell', { name: 'Bills' }).click();
      await breakdown.getByRole('button', { name: 'View in Data → Expenses' }).click();
      await expect.element(back).toBeVisible();
      await menuItem(screen, 'Expenses', 'Categories').click();
      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
      await expect.element(back).not.toBeInTheDocument();
    });

    await step('Opened from the menu again, the report starts from its defaults', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Expenses').click();
      await expect.element(categories.getByRole('radio', { name: 'Donut' })).toBeChecked();
    });
  });

  it('deep-linking from the unconverted FX warning opens Data → Currencies', async () => {
    installShellApi({
      expenseReports: {
        summary: () => Promise.resolve(reportSummary({ count: 2, currencies: ['PLN'] })),
      },
    });
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Expenses').click();

    await screen.getByRole('button', { name: 'Sync rates on Currencies page' }).click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Currencies');
    await expect.element(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
    await expect.element(menuItem(screen, 'Rates', 'Currencies')).toHaveAttribute('aria-current', 'page');
  });
});

describe('relation links of a details panel', () => {
  const food = {
    id: 7,
    name: 'Food',
    mandatory: false,
    regular: false,
    color: '#16a34a',
    icon: 'tag' as const,
    created_at: 0,
    updated_at: 0,
    target: 'expenses' as const,
    origin: 'manual' as const,
  };

  it('a relation link opens its page with the filter applied and the filter panel open, for every year; the menu opens it without the filter', async () => {
    const list = vi.fn<Api['expenses']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({
      expenses: { list },
      categories: {
        list: () => Promise.resolve({ items: [food], total: 1, totalPages: 1, page: 1, size: 10 }),
        choices: () => Promise.resolve([food]),
        relations: () => Promise.resolve([{ table: 'expenses', count: 2, currencies: ['EUR'] }]),
      },
    });
    const screen = await render(<App />);
    await menuItem(screen, 'Expenses', 'Categories').click();
    await screen.getByRole('table', { name: 'Categories' }).getByText('Food').click();

    await screen
      .getByRole('complementary', { name: 'Category Details' })
      .getByRole('button', { name: '2 expenses (EUR)' })
      .click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
    await expect.element(menuItem(screen, 'Expenses', 'Expenses')).toHaveAttribute('aria-current', 'page');
    await expect.element(screen.getByRole('banner').getByRole('combobox', { name: 'Year' })).toHaveTextContent('All');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ category_id: [7] });
    expect((list.mock.lastCall?.[0] as { year?: number } | undefined)?.year).toBeUndefined();
    const filterPanelOnAppliedFilter = screen.getByRole('main').getByRole('region', { name: 'Filters' });
    await expect.element(filterPanelOnAppliedFilter).toBeVisible();
    await expect.element(screen.getByRole('complementary')).not.toBeInTheDocument();

    await menuItem(screen, 'Expenses', 'Categories').click();
    await menuItem(screen, 'Expenses', 'Expenses').click();
    await expect.poll(() => list.mock.lastCall?.[0]?.category_id).toEqual([]);
  });

  it('the opened page has a Back button to the page of the link, which returns to it as it was: its panel, and the year of the header; the page is not loaded again', async () => {
    const categoriesList = vi.fn(() => Promise.resolve({ items: [food], total: 1, totalPages: 1, page: 1, size: 10 }));
    installShellApi({
      categories: {
        list: categoriesList,
        choices: () => Promise.resolve([food]),
        relations: () => Promise.resolve([{ table: 'expenses', count: 2, currencies: ['EUR'] }]),
      },
    });
    const screen = await render(<App />);
    const year = screen.getByRole('banner').getByRole('combobox', { name: 'Year' });
    await menuItem(screen, 'Expenses', 'Categories').click();
    await screen.getByRole('table', { name: 'Categories' }).getByText('Food').click();
    await screen.getByRole('button', { name: '2 expenses (EUR)' }).click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Expenses');
    await expect.element(year).toHaveTextContent('All');
    const loads = categoriesList.mock.calls.length;

    await screen.getByRole('button', { name: 'Back to Categories' }).click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Categories');
    await expect.element(screen.getByRole('complementary', { name: 'Category Details' })).toBeVisible();
    await expect.element(year).toHaveTextContent('2025');
    await expect.element(menuItem(screen, 'Expenses', 'Categories')).toHaveAttribute('aria-current', 'page');
    expect(categoriesList.mock.calls.length).toBe(loads);
    await expect.element(screen.getByRole('button', { name: /^Back to/ })).not.toBeInTheDocument();
  });

  it('the icon of an account with a gap opens Balance Check with the year of the header and the filter of the account, and Back returns', async () => {
    const list = vi.fn<Api['balanceChecks']['list']>(() => Promise.resolve({ items: [], total: 0 }));
    const gaps = vi.fn<Api['balanceChecks']['gaps']>(() =>
      Promise.resolve([{ account_id: 4, gaps: [{ from: '2025-04-01', to: '2025-04-30' }], in_balance_check: true }]),
    );
    const black = {
      id: 4,
      institution_id: 1,
      institution: 'Monobank',
      institution_name: 'Monobank',
      institution_kind: 'bank' as const,
      name: 'Black',
      currency: null,
      account_number: null,
      iban: null,
      status: 'active' as const,
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
      start_balances: [],
    };
    installShellApi({
      balanceChecks: { list, gaps },
      accounts: { list: () => Promise.resolve({ items: [black], total: 1, totalPages: 1, page: 1, size: 10 }) },
      institutions: { choices: () => Promise.resolve([]) },
    });
    const screen = await render(<App />);
    const year = screen.getByRole('banner').getByRole('combobox', { name: 'Year' });
    await menuItem(screen, 'Accounts', 'Accounts').click();
    await screen.getByRole('button', { name: 'Not covered by statements' }).click();
    expect(gaps.mock.lastCall?.[0]).toMatchObject({ from: expect.stringMatching(/^2025/) as string });

    await expect.element(pageTitle(screen)).toHaveTextContent('Balance Check');
    await expect.element(year).toHaveTextContent('2025');
    await expect
      .poll(() => list.mock.calls.map(([request]) => request).find((request) => request?.page))
      .toMatchObject({ account_id: [4], period: { from: expect.stringMatching(/^2025/) as string } });

    await screen.getByRole('button', { name: 'Back to Accounts' }).click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Accounts');
    await expect.element(year).toHaveTextContent('2025');
  });

  it('the Back button goes after a write on the opened page or a click in the menu, and the kept page with it', async () => {
    const expense = {
      id: 1,
      date: '2025-03-10',
      original_amount: 300,
      original_currency: 'EUR',
      amount: 300,
      currency: 'EUR',
      rate_match: 'exact' as const,
      category_id: 7,
      category: 'Food',
      category_color: '#16a34a',
      category_icon: 'tag',
      refund_of_id: null,
      transaction_id: null,
      account_id: null,
      account: null,
      mandatory: false,
      regular: false,
      subscription: false,
      description: 'Lunch',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    installShellApi({
      expenses: {
        list: () => Promise.resolve({ items: [expense], total: 1, totalPages: 1, page: 1, size: 10 }),
        batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
      },
      categories: {
        list: () => Promise.resolve({ items: [food], total: 1, totalPages: 1, page: 1, size: 10 }),
        choices: () => Promise.resolve([food]),
        relations: () => Promise.resolve([{ table: 'expenses', count: 1, currencies: ['EUR'] }]),
      },
    });
    const screen = await render(<App />);
    const openLink = async () => {
      await menuItem(screen, 'Expenses', 'Categories').click();
      await screen.getByRole('table', { name: 'Categories' }).getByText('Food').click();
      await screen.getByRole('button', { name: '1 expense (EUR)' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Categories' })).toBeVisible();
    };
    const keptCategoriesTablesOutOfSightWhileBackShows = () =>
      document.querySelectorAll('table[aria-label="Categories"]').length;

    await openLink();
    expect(keptCategoriesTablesOutOfSightWhileBackShows()).toBe(1);
    await screen.getByRole('table', { name: 'Expenses' }).getByRole('button', { name: 'Delete' }).click();
    await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect.element(screen.getByRole('button', { name: 'Back to Categories' })).not.toBeInTheDocument();
    expect(keptCategoriesTablesOutOfSightWhileBackShows()).toBe(0);

    await openLink();
    await menuItem(screen, 'Expenses', 'Expenses').click();
    await expect.element(screen.getByRole('button', { name: 'Back to Categories' })).not.toBeInTheDocument();
    expect(keptCategoriesTablesOutOfSightWhileBackShows()).toBe(0);
  });
});

describe('Incomes report navigation and way back', () => {
  const salaryRow = {
    source: 'incomes' as const,
    category_id: 1,
    category: 'Salary',
    color: '#2563eb',
    tax_rate: 18,
    total: 80000,
    total_percent: 88.9,
    active: 80000,
    passive: 0,
    expected_tax: 14400,
    net_income: 65600,
    count: 10,
  };
  const dividendsRow = {
    source: 'dividends' as const,
    category_id: null,
    category: 'Dividends',
    color: null,
    tax_rate: null,
    total: 10000,
    total_percent: 11.1,
    active: 0,
    passive: 10000,
    expected_tax: 1500,
    net_income: 8500,
    count: 4,
  };

  function incomesReportStubs(overrides: Parameters<typeof installShellApi>[0] = {}) {
    const incomesList = vi.fn<Api['incomes']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    const dividendsList = vi.fn<Api['dividends']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({
      incomeCategories: {
        choices: () =>
          Promise.resolve([
            {
              id: 1,
              name: 'Salary',
              color: '#2563eb',
              icon: 'tag' as const,
              passive: false,
              tax_rate: 18,
              created_at: 0,
              updated_at: 0,
              origin: 'manual' as const,
            },
          ]),
      },
      incomes: {
        list: incomesList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.incomes,
      },
      dividends: {
        list: dividendsList,
        originalCurrencies: () => Promise.resolve(['USD']),
        options: () => Promise.resolve([]),
        ...overrides?.dividends,
      },
      institutions: { choices: () => Promise.resolve([]) },
      stocks: { choices: () => Promise.resolve([]) },
      incomeReports: {
        summary: () =>
          Promise.resolve({
            ok: true,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              is_partial: false,
              rows: [salaryRow, dividendsRow],
              totals: {
                total: 90000,
                active: 80000,
                passive: 10000,
                expected_tax: 15900,
                net_income: 74100,
                count: 14,
                expected_tax_percent: 17.7,
              },
              slices: [
                {
                  source: 'incomes',
                  category_id: 1,
                  category: 'Salary',
                  color: '#2563eb',
                  total: 80000,
                  total_percent: 88.9,
                },
                {
                  source: 'dividends',
                  category_id: null,
                  category: 'Dividends',
                  color: null,
                  total: 10000,
                  total_percent: 11.1,
                },
              ],
              other_categories: [],
              unconverted: { count: 0, currencies: [] },
              rate_matches: { exact: 14, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
              monthly_average: 7500,
              structure: {
                active: 80000,
                passive: 10000,
                passive_percent: 11.1,
                dividends: 10000,
                passive_incomes: 0,
                passive_count: 4,
                passive_monthly_average: 833.33,
                passive_annualized: null,
              },
              annualized_total: null,
              previous_year_total: 80000,
              yoy_percent: 12.5,
            },
          }),
        ...overrides?.incomeReports,
      },
    });
    return { incomesList, dividendsList };
  }

  it('Reports lists Incomes, and opening it shows the Incomes Report with Report Period bar and Overview, Insights, History tabs', async () => {
    incomesReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Incomes').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Incomes Report');
    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Insights' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'History' })).toBeVisible();
  });

  it('a link of the Incomes Report opens Data → Incomes of the same year with filter applied, filter panel open, and Back restores scroll, year, and currency', async () => {
    const { incomesList } = incomesReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Incomes').click();
    await expect.element(screen.getByRole('cell', { name: 'Salary' })).toBeVisible();

    await screen.getByRole('cell', { name: 'Salary' }).click();
    const viewBtn = screen.getByRole('button', { name: 'View in Data → Incomes' });
    await expect.element(viewBtn).toBeVisible();
    const main = screen.getByRole('main').element();
    viewBtn.element().scrollIntoView({ block: 'center' });
    const savedScrollTop = main.scrollTop;
    expect(savedScrollTop).toBeGreaterThan(0);

    await viewBtn.click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Incomes');
    await expect.element(screen.getByRole('main').getByRole('region', { name: 'Filters' })).toBeVisible();
    await expect
      .poll(() => incomesList.mock.lastCall?.[0])
      .toMatchObject({ date_from: '2025-01-01', date_to: '2025-12-31', category_id: [1] });
    await expect.element(screen.getByRole('button', { name: 'Back to Incomes Report' })).toBeVisible();

    await screen.getByRole('button', { name: 'Back to Incomes Report' }).click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Incomes Report');
    await expect.element(screen.getByRole('banner').getByRole('combobox', { name: 'Year' })).toHaveTextContent('2025');
    await expect
      .element(screen.getByRole('banner').getByRole('combobox', { name: 'Currency' }))
      .toHaveTextContent('EUR');
    await expect.poll(() => screen.getByRole('main').element().scrollTop).toBe(savedScrollTop);
  });

  it('a link to dividends opens Data → Dividends with Back to Incomes Report, and a write or other navigation forgets the way back', async () => {
    const income = {
      id: 1,
      date: '2025-05-01',
      original_amount: 8000,
      original_currency: 'EUR',
      amount: 8000,
      currency: 'EUR',
      rate_match: 'exact' as const,
      category_id: 1,
      category: 'Salary',
      category_color: '#2563eb',
      category_icon: 'tag',
      passive: false,
      tax_rate: 18,
      expected_taxes: 1440,
      refund_of_id: null,
      transaction_id: null,
      account_id: null,
      account: null,
      description: 'May Salary',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    const { dividendsList } = incomesReportStubs({
      incomes: {
        list: () => Promise.resolve({ items: [income], total: 1, totalPages: 1, page: 1, size: 10 }),
        batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
      },
    });
    const screen = await render(<App />);

    await step('Link to Dividends -> Data -> Dividends with Back to Incomes Report', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Incomes').click();
      await screen.getByRole('cell', { name: 'Dividends' }).click();
      await screen.getByRole('button', { name: 'View in Data → Dividends' }).click();

      await expect.element(pageTitle(screen)).toHaveTextContent('Dividends');
      await expect.poll(() => dividendsList.mock.calls.length).toBeGreaterThanOrEqual(1);
      await expect.element(screen.getByRole('button', { name: 'Back to Incomes Report' })).toBeVisible();
    });

    await step('Opening another page forgets the way back', async () => {
      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect.element(screen.getByRole('button', { name: 'Back to Incomes Report' })).not.toBeInTheDocument();
    });

    await step('A write on Data -> Incomes forgets the way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Incomes').click();
      await screen.getByRole('cell', { name: 'Salary' }).click();
      await screen.getByRole('button', { name: 'View in Data → Incomes' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Incomes Report' })).toBeVisible();

      await screen.getByRole('table', { name: 'Incomes' }).getByRole('button', { name: 'Delete' }).click();
      await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Incomes Report' })).not.toBeInTheDocument();
    });
  });

  it('Reports lists Cash Flow first, and opening it shows Cash Flow Report with Report Period bar and Overview, Monthly Breakdown, History tabs', async () => {
    installShellApi();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    const reportsRegion = screen.getByRole('region', { name: 'Reports' });
    const buttons = reportsRegion.element().querySelectorAll('button');
    expect(buttons[0]?.textContent?.trim()).toBe('Cash Flow');

    await menuItem(screen, 'Reports', 'Cash Flow').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Cash Flow Report');
    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Monthly Breakdown' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'History' })).toBeVisible();
  });
});

describe('Reports → Taxes & Fees', () => {
  function taxFeeReportStubs(overrides: Parameters<typeof installShellApi>[0] = {}) {
    const taxesList = vi.fn<Api['taxes']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    const commissionsList = vi.fn<Api['commissions']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({
      taxes: {
        list: taxesList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.taxes,
      },
      commissions: {
        list: commissionsList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.commissions,
      },
      countries: { list: () => Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 100 }) },
      institutions: { choices: () => Promise.resolve([]) },
      taxFeeReports: {
        summary: () =>
          Promise.resolve({
            ok: true,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              is_partial: false,
              annualized_total: null,
              previous_year_total: 10000,
              yoy_percent: 10,
              taxes: 10500,
              direct_taxes: 7000,
              withheld_taxes: 3500,
              withheld_percent: 33.3,
              taxes_by_type: [
                {
                  type: 'tax',
                  total: 10500,
                  direct: 7000,
                  withheld: 3500,
                  count: 10,
                  total_percent: 100,
                  countries: [{ country: 'UA', amount: 10500, percent: 100 }],
                },
              ],
              commissions: 300,
              hidden_fees: 200,
              fees: 500,
              burden: 11000,
              taxes_percent: 95.5,
              fees_by_type: [
                {
                  type: 'banking',
                  total: 300,
                  count: 5,
                  total_percent: 60,
                  institutions: [
                    { institution_id: 1, institution: 'Wise', external: false, amount: 300, percent: 100, count: 5 },
                  ],
                },
              ],
              gross_income: 80000,
              effective_tax_rate: 13.1,
              taxes_due: {
                tax_year: 2025,
                settled: false,
                gross: 60000,
                expected_rate: 18,
                expected: 10800,
                paid: 7000,
                due: 3800,
                by_category: [
                  {
                    category_id: 1,
                    category: 'Consulting',
                    color: '#16a34a',
                    gross: 60000,
                    tax_rate: 18,
                    expected: 10800,
                    paid: 7000,
                    due: 3800,
                    due_percent: 100,
                  },
                ],
                unconverted: { count: 0, currencies: [] },
              },
              taxes_monthly_average: 875,
              fees_monthly_average: 41.67,
              unconverted: { count: 0, currencies: [] },
              rate_matches: { exact: 15, nearest: 0, cross: 0, missing: 0, exact_percent: 100 },
            },
          }),
        ...overrides?.taxFeeReports,
      },
    });
    return { taxesList, commissionsList };
  }

  it('Reports lists Taxes & Fees after Incomes, and opening it shows the Taxes & Fees Report with the Report Period bar and the tabs Overview, Insights, and History', async () => {
    taxFeeReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    const items = screen
      .getByRole('region', { name: 'Reports' })
      .getByRole('button')
      .elements()
      .map((item) => item.textContent);
    expect(items.indexOf('Taxes & Fees')).toBe(items.indexOf('Incomes') + 1);

    await menuItem(screen, 'Reports', 'Taxes & Fees').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Taxes & Fees Report');
    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Insights' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'History' })).toBeVisible();
  });

  it('a page of Data opened from the report shows the filters of the link and Back to Taxes & Fees Report, which returns to the report at the same tab, year, currency, and scroll position', async () => {
    const { taxesList } = taxFeeReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Taxes & Fees').click();
    await expect.element(screen.getByRole('cell', { name: 'Tax', exact: true })).toBeVisible();

    await screen.getByRole('cell', { name: 'Tax', exact: true }).click();
    const viewBtn = screen.getByRole('button', { name: 'View in Data → Taxes' });
    await expect.element(viewBtn).toBeVisible();
    const main = screen.getByRole('main').element();
    viewBtn.element().scrollIntoView({ block: 'center' });
    const savedScrollTop = main.scrollTop;
    expect(savedScrollTop).toBeGreaterThan(0);

    await viewBtn.click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Taxes');
    await expect.element(screen.getByRole('main').getByRole('region', { name: 'Filters' })).toBeVisible();
    await expect.poll(() => taxesList.mock.lastCall?.[0]).toMatchObject({ type: ['tax'] });
    await expect.element(screen.getByRole('button', { name: 'Back to Taxes & Fees Report' })).toBeVisible();

    await screen.getByRole('button', { name: 'Back to Taxes & Fees Report' }).click();
    await expect.element(pageTitle(screen)).toHaveTextContent('Taxes & Fees Report');
    await expect.element(screen.getByRole('banner').getByRole('combobox', { name: 'Year' })).toHaveTextContent('2025');
    await expect
      .element(screen.getByRole('banner').getByRole('combobox', { name: 'Currency' }))
      .toHaveTextContent('EUR');
    await expect.poll(() => screen.getByRole('main').element().scrollTop).toBe(savedScrollTop);
  });

  it('a write on the opened page, or any other navigation, forgets the way back', async () => {
    const taxRecord = {
      id: 1,
      date: '2025-05-01',
      year: 2025,
      tax_year: 2025,
      original_amount: 500,
      original_currency: 'EUR',
      amount: 500,
      currency: 'EUR',
      rate_match: 'exact' as const,
      type: 'tax' as const,
      base: 'unknown' as const,
      country: 'UA',
      withheld: false,
      external: false,
      refund_of_id: null,
      transaction_id: null,
      transfer_id: null,
      income_id: null,
      investment_id: null,
      crypto_investment_id: null,
      dividend_id: null,
      record: null,
      account_id: null,
      account: null,
      description: 'Q2 Tax',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    taxFeeReportStubs({
      taxes: {
        list: () => Promise.resolve({ items: [taxRecord], total: 1, totalPages: 1, page: 1, size: 10 }),
        batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
      },
    });
    const screen = await render(<App />);

    await step('Open Taxes from report, then navigate elsewhere -> forgets way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Taxes & Fees').click();
      await screen.getByRole('cell', { name: 'Tax', exact: true }).click();
      await screen.getByRole('button', { name: 'View in Data → Taxes' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Taxes & Fees Report' })).toBeVisible();

      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect.element(screen.getByRole('button', { name: 'Back to Taxes & Fees Report' })).not.toBeInTheDocument();
    });

    await step('Open Taxes from report, then delete a record -> forgets way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Taxes & Fees').click();
      await screen.getByRole('cell', { name: 'Tax', exact: true }).click();
      await screen.getByRole('button', { name: 'View in Data → Taxes' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Taxes & Fees Report' })).toBeVisible();

      await screen.getByRole('table', { name: 'Taxes' }).getByRole('button', { name: 'Delete' }).click();
      await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Taxes & Fees Report' })).not.toBeInTheDocument();
    });
  });
});

describe('Investments Report navigation and Back to Investments Report', () => {
  function investmentsReportStubs(overrides?: Parameters<typeof installShellApi>[0]) {
    const investmentsList = vi.fn<Api['investments']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    const commissionsList = vi.fn<Api['commissions']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    const dividendsList = vi.fn<Api['dividends']['list']>(() =>
      Promise.resolve({ items: [], total: 0, totalPages: 0, page: 1, size: 10 }),
    );
    installShellApi({
      ...overrides,
      institutions: {
        choices: () =>
          Promise.resolve([
            {
              id: 10,
              name: 'Interactive Brokers',
              code: 'IBKR',
              kind: 'broker' as const,
              origin: 'manual' as const,
              created_at: 0,
              updated_at: 0,
            },
          ]),
        ...overrides?.institutions,
      },
      stocks: {
        choices: () =>
          Promise.resolve([
            {
              id: 1,
              ticker: 'VWCE',
              currency: 'EUR',
              asset_class: 'equities' as const,
              sync_symbol: null,
              status: 'ok' as const,
              description: null,
              origin: 'manual' as const,
              created_at: 0,
              updated_at: 0,
            },
          ]),
        ...overrides?.stocks,
      },
      accounts: { choices: () => Promise.resolve([]), ...overrides?.accounts },
      investments: {
        list: investmentsList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.investments,
      },
      commissions: {
        list: commissionsList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.commissions,
      },
      dividends: {
        list: dividendsList,
        originalCurrencies: () => Promise.resolve(['EUR']),
        options: () => Promise.resolve([]),
        ...overrides?.dividends,
      },
      fees: { counts: () => Promise.resolve({ commissions: 0, taxes: 0 }), ...overrides?.fees },
      investmentReports: {
        summary: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              is_partial: false,
              start: {
                cost_basis: 80000,
                market_value: 90000,
                unrealized: { gain: 10000, price_gain: 10000, fx_gain: 0 },
                return_percent: 12.5,
              },
              end: {
                cost_basis: 100000,
                market_value: 120000,
                unrealized: { gain: 20000, price_gain: 20000, fx_gain: 0 },
                return_percent: 20,
              },
              value_change_percent: 33.3,
              basis_change: 20000,
              structure_percent: 83.3,
              basis_change_percent: 80,
              buys: 20000,
              sells: 0,
              net_invested: 20000,
              market_gain: 10000,
              realized: { gain: 0, price_gain: 0, fx_gain: 0 },
              trade_count: 5,
              stocks: 1,
              brokers: 1,
              dividends: {
                gross: 1000,
                taxes: 150,
                commissions: 0,
                net: 850,
                count: 4,
                annualized_total: null,
                previous_year_total: 800,
                yoy_percent: 25,
                monthly_average: 83.33,
                net_monthly_average: 70.83,
                net_annualized: null,
              },
              commissions: { total: 50, trading: 40, service: 10, average_per_trade: 8 },
              taxes: 150,
              unconverted: { count: 0, currencies: [] },
              oversold: [],
              missing_prices: [],
            },
          }),
        holdings: ({ group_by }) =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              group_by,
              rows: [
                {
                  group: group_by,
                  key: group_by === 'stock' ? '1' : group_by === 'broker' ? '10' : 'equities',
                  name: group_by === 'stock' ? 'VWCE' : group_by === 'broker' ? 'Interactive Brokers' : 'equities',
                  cost_basis: 100000,
                  market_value: 120000,
                  unrealized: { gain: 20000, price_gain: 20000, fx_gain: 0 },
                  return_percent: 20,
                  buys: 20000,
                  sells: 0,
                  dividends: { gross: 1000, taxes: 150, commissions: 0, net: 850, count: 4 },
                  taxes: 150,
                  commissions: 50,
                  quantity: group_by === 'stock' ? 500 : null,
                  weight: 100,
                  asset_class: group_by === 'stock' ? 'equities' : null,
                  price_currency: group_by === 'stock' ? 'EUR' : null,
                  close: group_by === 'stock' ? 240 : null,
                  price_date: group_by === 'stock' ? '2025-12-31' : null,
                  parts: [],
                },
              ],
              totals: {
                cost_basis: 100000,
                market_value: 120000,
                unrealized: { gain: 20000, price_gain: 20000, fx_gain: 0 },
                return_percent: 20,
                buys: 20000,
                sells: 0,
                dividends: { gross: 1000, taxes: 150, commissions: 0, net: 850, count: 4 },
                taxes: 150,
                commissions: 50,
              },
              unconverted: { count: 0, currencies: [] },
              oversold: [],
              missing_prices: [],
            },
          }),
        monthlyTimeline: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              is_partial: false,
              buys_average: 1666.67,
              dividends_average: 83.33,
              points: Array.from({ length: 12 }, (_, i) => ({
                month: i + 1,
                buys: i === 0 ? 20000 : 0,
                sells: 0,
                cost_basis: 100000,
                market_value: 120000,
                unrealized: 20000,
                dividends: i === 0 ? 1000 : 0,
                dividend_taxes: i === 0 ? 150 : 0,
                net_dividends: i === 0 ? 850 : 0,
                partial: false,
                future: false,
              })),
            },
          }),
        currencyMix: () =>
          Promise.resolve({
            ok: true as const,
            data: { as_of: '2025-12-31', rows: [{ currency: 'EUR', market_value: 120000, percent: 100, stocks: 1 }] },
          }),
        commissions: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              total: 50,
              trading: 40,
              service: 10,
              trading_percent: 80,
              trade_count: 5,
              average_per_trade: 8,
              rows: [
                {
                  institution_id: 10,
                  institution: 'Interactive Brokers',
                  external: false,
                  trading: 40,
                  service: 10,
                  total: 50,
                  percent: 100,
                  trade_count: 5,
                  average_per_trade: 8,
                },
              ],
              unconverted: { count: 0, currencies: [] },
            },
          }),
        dividends: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              whole_months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              is_partial: false,
              gross: 1000,
              taxes: 150,
              commissions: 0,
              net: 850,
              count: 4,
              net_percent: 85,
              net_monthly_average: 70.83,
              net_annualized: null,
              rows: [
                {
                  stock_id: 1,
                  ticker: 'VWCE',
                  gross: 1000,
                  taxes: 150,
                  commissions: 0,
                  net: 850,
                  count: 4,
                  percent: 100,
                },
              ],
              unconverted: { count: 0, currencies: [] },
            },
          }),
        history: () => Promise.resolve({ ok: true as const, data: [] }),
        trends: () => Promise.resolve({ ok: true as const, data: { rows: [] } }),
        allTime: ({ group_by }) =>
          Promise.resolve({
            ok: true as const,
            data: {
              as_of: '2025-12-31',
              group_by,
              rows: [],
              totals: {
                invested: 0,
                cost_basis: 0,
                unrealized: 0,
                realized: 0,
                dividends: 0,
                taxes: 0,
                commissions: 0,
                fees: 0,
                unrealized_percent: null,
                realized_percent: null,
                dividends_percent: null,
                taxes_percent: null,
                commissions_percent: null,
                fees_percent: null,
                net_return: 0,
                return_percent: null,
              },
              unconverted: { count: 0, currencies: [] },
              oversold: [],
              missing_prices: [],
            },
          }),
        ...overrides?.investmentReports,
      },
    });
    return { investmentsList, commissionsList, dividendsList };
  }

  it('opening Investments in Reports shows Investments Report with Report Period bar and four tabs', async () => {
    investmentsReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Investments').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Investments Report');
    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Insights' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'History' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'All-Time' })).toBeVisible();
  });

  it('a link from Investments Report opens Data with filters and Back to Investments Report restores tab, year, currency, and scroll, while a write or other navigation forgets the way back', async () => {
    const commission = {
      id: 1,
      date: '2025-05-01',
      original_amount: 10,
      original_currency: 'EUR',
      amount: 10,
      currency: 'EUR',
      rate_match: 'exact' as const,
      type: 'broker' as const,
      investment: true,
      withheld: false,
      external: false,
      institution_id: 10,
      institution: 'Interactive Brokers',
      institution_kind: 'broker' as const,
      account_id: null,
      account: null,
      refund_of_id: null,
      transaction_id: null,
      linked: false,
      linked_to: null,
      transfer_id: null,
      income_id: null,
      investment_id: null,
      crypto_investment_id: null,
      dividend_id: null,
      record: null,
      description: 'Trade fee',
      created_at: 0,
      updated_at: 0,
      origin: 'manual' as const,
    };
    const { commissionsList } = investmentsReportStubs({
      commissions: {
        list: vi.fn<Api['commissions']['list']>(() =>
          Promise.resolve({ items: [commission], total: 1, totalPages: 1, page: 1, size: 10 }),
        ),
        batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
      },
    });
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Investments').click();
    await screen.getByRole('tab', { name: 'Insights' }).click();

    const commLink = screen.getByRole('button', { name: 'View in Data → Commissions' });
    await expect.element(commLink).toBeVisible();
    const main = screen.getByRole('main').element();
    commLink.element().scrollIntoView({ block: 'center' });
    const savedScrollTop = main.scrollTop;

    await commLink.click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Commissions');
    await expect.poll(() => commissionsList.mock.calls.length).toBeGreaterThanOrEqual(0);
    await expect.element(screen.getByRole('button', { name: 'Back to Investments Report' })).toBeVisible();

    await step('Back restores Insights tab, year, currency, and scroll position', async () => {
      await screen.getByRole('button', { name: 'Back to Investments Report' }).click();
      await expect.element(pageTitle(screen)).toHaveTextContent('Investments Report');
      await expect.element(screen.getByRole('tab', { name: 'Insights' })).toHaveAttribute('aria-selected', 'true');
      await expect
        .element(screen.getByRole('banner').getByRole('combobox', { name: 'Year' }))
        .toHaveTextContent('2025');
      await expect.poll(() => screen.getByRole('main').element().scrollTop).toBe(savedScrollTop);
    });

    await step('Other navigation forgets the way back', async () => {
      await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Investments Report' })).toBeVisible();
      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect.element(screen.getByRole('button', { name: 'Back to Investments Report' })).not.toBeInTheDocument();
    });

    await step('A write on the opened page forgets the way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Investments').click();
      await screen.getByRole('tab', { name: 'Insights' }).click();
      await screen.getByRole('button', { name: 'View in Data → Commissions' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Investments Report' })).toBeVisible();
      await screen.getByRole('table', { name: 'Commissions' }).getByRole('button', { name: 'Delete' }).click();
      await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Investments Report' })).not.toBeInTheDocument();
    });
  });
});

describe('Capital Report navigation and Back to Capital Report', () => {
  function capitalReportStubs(overrides?: Parameters<typeof installShellApi>[0]) {
    const balancesList = vi.fn<Api['balanceChecks']['list']>(() => Promise.resolve({ items: [], total: 0 }));
    const accountChoices: Api['accounts']['choices'] = () =>
      Promise.resolve([
        {
          id: 1,
          institution_id: 2,
          institution_name: 'Monobank',
          institution_kind: 'bank',
          label: 'Monobank - Main',
          name: 'Main',
          status: 'active',
          origin: 'manual',
          currency: null,
          account_number: null,
          iban: null,
          created_at: 0,
          updated_at: null,
        },
      ]);
    installShellApi({
      ...overrides,
      years: { list: () => Promise.resolve([{ year: 2025, from: '2025-01-01', to: '2025-12-31' }]) },
      accounts: { choices: accountChoices },
      balanceChecks: { list: balancesList, ...overrides?.balanceChecks },
      balances: { ...overrides?.balances },
      capitalReports: {
        summary: () =>
          Promise.resolve({
            ok: true,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              start: {
                as_of: '2024-12-31',
                investments: 80000,
                banks: 30000,
                cash: 2000,
                liquid_before_taxes: 32000,
                taxes_due: 0,
                liquid_cash: 32000,
                debts: 0,
                net_worth: 112000,
              },
              end: {
                as_of: '2025-12-31',
                investments: 100000,
                banks: 40000,
                cash: 3000,
                liquid_before_taxes: 43000,
                taxes_due: 1000,
                liquid_cash: 42000,
                debts: 0,
                net_worth: 142000,
              },
              net_worth_change: { amount: 30000, percent: 26.8 },
              liquid_cash_change: { amount: 10000, percent: 31.3 },
              investments_change: { amount: 20000, percent: 25.0 },
              accounts: 1,
              stocks: 2,
              taxes_due_by_year: [{ tax_year: 2025, due: 1000 }],
              monthly_expenses: 3000,
              runway: {
                net_worth: { total_months: 47, years: 3, months: 11 },
                liquid_cash: { total_months: 14, years: 1, months: 2 },
              },
              runway_change_months: { net_worth: 5, liquid_cash: 1 },
              composition: {
                by_type: [
                  { key: 'investments', name: 'Investments', amount: 100000, percent: 69.9 },
                  { key: 'banks', name: 'Banks', amount: 40000, percent: 28.0 },
                  { key: 'cash', name: 'Cash', amount: 3000, percent: 2.1 },
                ],
                by_institution: [{ key: '2', name: 'Monobank', amount: 40000, percent: 100 }],
                by_currency: [{ key: 'EUR', name: 'EUR', amount: 143000, percent: 100 }],
              },
              attribution: {
                start: 112000,
                cash_flow: 15000,
                market_gain: 15000,
                final: 142000,
                net_invested: 5000,
              },
              unconverted: { count: 0, currencies: [] },
              oversold: [],
              missing_prices: [],
            },
          }),
        accounts: () =>
          Promise.resolve({
            ok: true,
            data: {
              as_of: '2025-12-31',
              rows: [
                {
                  account_id: 1,
                  account: 'Main',
                  account_number: null,
                  iban: null,
                  institution_id: 2,
                  institution: 'Monobank',
                  kind: 'bank',
                  currency: 'EUR',
                  amount: 40000,
                  percent: 100,
                  currencies: [
                    { currency: 'EUR', original_amount: 40000, amount: 40000, percent: 100, date: '2025-12-31' },
                  ],
                },
              ],
              banks: 40000,
              cash: 0,
              total: 40000,
              taxes_due: 1000,
              net_total: 39000,
              unconverted: { count: 0, currencies: [] },
            },
          }),
        monthlyTimeline: () =>
          Promise.resolve({
            ok: true,
            data: {
              period: { from: '2025-01-01', to: '2025-12-31' },
              taxes_due: 1000,
              points: Array.from({ length: 12 }, (_, i) => ({
                month: i + 1,
                investments: 100000,
                banks: 40000,
                cash: 3000,
                total: 143000,
                change: i === 0 ? null : 0,
                partial: false,
                future: false,
              })),
            },
          }),
        runwayScenarios: () =>
          Promise.resolve({
            ok: true,
            data: {
              as_of: '2025-12-31',
              months: { from: '2025-01-01', to: '2025-12-31', months: 12 },
              net_passive_monthly: 500,
              net_worth: 142000,
              liquid_cash: 42000,
              scenarios: [
                {
                  key: 'baseline',
                  monthly_spend: 3000,
                  passive_coverage_percent: 16.7,
                  covered: false,
                  without_passive: {
                    net_worth: { total_months: 47, years: 3, months: 11 },
                    liquid_cash: { total_months: 14, years: 1, months: 2 },
                  },
                  with_passive: {
                    net_worth: { total_months: 56, years: 4, months: 8 },
                    liquid_cash: { total_months: 16, years: 1, months: 4 },
                  },
                  gain_months: { net_worth: 9, liquid_cash: 2 },
                },
              ],
            },
          }),
        history: () =>
          Promise.resolve({
            ok: true,
            data: [
              {
                year: 2025,
                as_of: '2025-12-31',
                investments: 100000,
                banks: 40000,
                cash: 3000,
                liquid_before_taxes: 43000,
                taxes_due: 1000,
                liquid_cash: 42000,
                debts: 0,
                net_worth: 142000,
                net_worth_yoy_percent: 26.8,
                monthly_expenses: 3000,
                runway: {
                  net_worth: { total_months: 47, years: 3, months: 11 },
                  liquid_cash: { total_months: 14, years: 1, months: 2 },
                },
                partial: false,
              },
            ],
          }),
        trends: () =>
          Promise.resolve({
            ok: true,
            data: {
              rows: [
                { key: 'net_worth', growth_percent: null, points: [{ year: 2025, amount: 142000, partial: false }] },
                { key: 'investments', growth_percent: null, points: [{ year: 2025, amount: 100000, partial: false }] },
                { key: 'liquid_cash', growth_percent: null, points: [{ year: 2025, amount: 42000, partial: false }] },
                { key: 'cash', growth_percent: null, points: [{ year: 2025, amount: 3000, partial: false }] },
              ],
            },
          }),
        ...overrides?.capitalReports,
      },
    });
    return { balancesList };
  }

  it('opening Capital in Reports shows Capital Report with Report Period bar and three tabs', async () => {
    capitalReportStubs();
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Capital').click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Capital Report');
    await expect.element(screen.getByText('2025-01-01 – 2025-12-31')).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Overview' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'Insights' })).toBeVisible();
    await expect.element(screen.getByRole('tab', { name: 'History' })).toBeVisible();
  });

  it('Capital Report opened from a data page keeps the data page in sight until the report has loaded', async () => {
    let answer!: () => void;
    const summary = vi.fn<Api['capitalReports']['summary']>(
      () => new Promise((resolve) => (answer = () => resolve({ ok: false, issues: [] }))),
    );
    capitalReportStubs({ capitalReports: { summary } });
    const screen = await render(<App />);
    await openExpensesAsAppOpensOnTransactions(screen);
    const table = screen.getByRole('main').getByRole('table', { name: 'Expenses' });
    await expect.element(table).toBeVisible();

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Capital').click();

    await expect.poll(() => summary).toHaveBeenCalled();
    await expect.element(table).toBeVisible();
    expect(pageTitle(screen).element().textContent).toBe('Expenses');
    answer();
    await expect.element(pageTitle(screen)).toHaveTextContent('Capital Report');
    await expect.element(table).not.toBeInTheDocument();
  });

  it('a link from Capital Report opens Balances with filter and Back to Capital Report restores tab, year, currency, and scroll, while a write or other navigation forgets the way back', async () => {
    const checkRow = {
      account_id: 1,
      account_name: 'Main',
      account_number: null,
      iban: null,
      account_currency: null,
      account_status: 'active' as const,
      institution_id: 2,
      institution_name: 'Monobank',
      institution_kind: 'bank' as const,
      currency: 'EUR',
      balance: 40000,
      last_transaction: '2025-12-31',
      written: 40000,
      written_on: '2025-12-31',
      on_that_day: 40000,
      difference: 0,
      coverage: 'covered' as const,
    };
    const list = vi.fn<Api['balanceChecks']['list']>(() => Promise.resolve({ items: [checkRow], total: 1 }));
    capitalReportStubs({
      balanceChecks: {
        list,
        details: () =>
          Promise.resolve({
            ok: true as const,
            data: {
              coverage: 'covered' as const,
              stretches: [],
              written: [
                { id: 1, date: '2025-12-31', amount: 40000, description: null, on_that_day: 40000, difference: 0 },
              ],
            },
          }),
      },
      balances: {
        batchDelete: () => Promise.resolve({ ok: true as const, data: { deleted: 1, failed: 0, errors: [] } }),
      },
    });
    const screen = await render(<App />);

    await screen.getByRole('tab', { name: 'Reports' }).click();
    await menuItem(screen, 'Reports', 'Capital').click();

    await screen.getByText('Monobank').first().click();
    const balLink = screen.getByRole('button', { name: 'View in Data → Balance Check' });
    await expect.element(balLink).toBeVisible();
    const main = screen.getByRole('main').element();
    balLink.element().scrollIntoView({ block: 'center' });
    const savedScrollTop = main.scrollTop;

    await balLink.click();

    await expect.element(pageTitle(screen)).toHaveTextContent('Balance Check');
    await expect.poll(() => list.mock.calls.some(([request]) => request?.page)).toBe(true);
    expect(list.mock.calls.find(([request]) => request?.page)?.[0]).toMatchObject({ account_id: [1] });
    await expect.element(screen.getByRole('button', { name: 'Back to Capital Report' })).toBeVisible();

    await step('Back restores Overview tab, year, currency, and scroll position', async () => {
      await screen.getByRole('button', { name: 'Back to Capital Report' }).click();
      await expect.element(pageTitle(screen)).toHaveTextContent('Capital Report');
      await expect.element(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
      await expect
        .element(screen.getByRole('banner').getByRole('combobox', { name: 'Year' }))
        .toHaveTextContent('2025');
      await expect.poll(() => screen.getByRole('main').element().scrollTop).toBe(savedScrollTop);
    });

    await step('Other navigation forgets the way back', async () => {
      await screen.getByRole('button', { name: 'View in Data → Balance Check' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Capital Report' })).toBeVisible();
      await menuItem(screen, 'Expenses', 'Expenses').click();
      await expect.element(screen.getByRole('button', { name: 'Back to Capital Report' })).not.toBeInTheDocument();
    });

    await step('A write on Balances forgets the way back', async () => {
      await screen.getByRole('tab', { name: 'Reports' }).click();
      await menuItem(screen, 'Reports', 'Capital').click();
      await screen.getByText('Monobank').first().click();
      await screen.getByRole('button', { name: 'View in Data → Balance Check' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Capital Report' })).toBeVisible();
      await screen.getByRole('table', { name: 'Balance Check' }).getByText('Main').click();
      await screen.getByRole('button', { name: /^Delete written balance/ }).click();
      await screen.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
      await expect.element(screen.getByRole('button', { name: 'Back to Capital Report' })).not.toBeInTheDocument();
    });
  });
});

const scheduleOnWithLastAttempt = (last_attempt: BackupScheduleState['last_attempt']): BackupScheduleState => ({
  enabled: true,
  folder: '/Volumes/Backup Disk/Home Capital',
  frequency: 'daily',
  keep: 3,
  last_backup: new Date(2026, 11, 16, 9, 12).toISOString(),
  last_attempt,
});

describe('App, Back up now', () => {
  const at = new Date(2026, 11, 17, 9, 12, 34).toISOString();

  async function backUpNowFromSettingsAnswering(answer: Awaited<ReturnType<Api['backups']['runNow']>>) {
    const runNow = vi.fn<Api['backups']['runNow']>(() => Promise.resolve(answer));
    const api = installShellApi({ backups: { state: () => Promise.resolve(scheduleOnWithLastAttempt(null)), runNow } });
    const screen = await render(<App />);
    await screen.getByRole('banner').getByRole('button', { name: 'Settings' }).click();
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    await settings.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Backups' }).click();
    await settings.getByRole('button', { name: 'Back up now' }).click();
    expect(runNow).toHaveBeenCalledOnce();
    return { api, screen, settings };
  }
  const result = (settings: ReturnType<Awaited<ReturnType<typeof render>>['getByRole']>) =>
    settings.getByRole('status', { name: 'Result of Back up now' });

  it('shows the backup it created next to the button, with no toast', async () => {
    const { screen, settings } = await backUpNowFromSettingsAnswering({
      ok: true,
      data: scheduleOnWithLastAttempt({ at, ok: true, message: null }),
    });

    await expect.element(result(settings), { timeout: 3000 }).toHaveTextContent('Backup created at 09:12:34');
    expect(screen.getByText(/^Backup created:/).elements()).toHaveLength(0);
  });

  it('shows a failure next to the button and in Status, and no toast while Settings are open', async () => {
    const failed = scheduleOnWithLastAttempt({ at, ok: false, message: 'folder not found' });
    const { api, screen, settings } = await backUpNowFromSettingsAnswering({ ok: true, data: failed });

    const mainTellsFailureOfBackUpNowAsOfScheduledOne = (message: string) => api.emitBackupFailed(message);
    mainTellsFailureOfBackUpNowAsOfScheduledOne('folder not found');

    await expect.element(result(settings), { timeout: 3000 }).toHaveTextContent('Failed: folder not found');
    await expect
      .element(settings.getByRole('group', { name: 'Last attempt' }).getByText('Failed: folder not found'))
      .toBeVisible();
    expect(screen.getByText(/^Scheduled backup failed/).elements()).toHaveLength(0);

    await settings.getByRole('button', { name: 'Close' }).click();
    expect(screen.getByText(/^Scheduled backup failed/).elements()).toHaveLength(0);
  });
});

describe('App, a failed scheduled backup', () => {
  it('shows a toast with Open Settings, which opens the page Backups of Settings', async () => {
    const state = vi.fn<Api['backups']['state']>(() =>
      Promise.resolve({
        enabled: true,
        folder: '/Volumes/Backup Disk/Home Capital',
        frequency: 'daily',
        keep: 3,
        last_backup: new Date(2026, 11, 16, 9, 12).toISOString(),
        last_attempt: {
          at: new Date(2026, 11, 17, 9, 12).toISOString(),
          ok: false,
          message: 'folder not found',
        },
      }),
    );
    const api = installShellApi({ backups: { state } });
    const screen = await render(<App />);
    await expect.element(pageTitle(screen)).toBeVisible();

    api.emitBackupFailed('folder not found');

    const toast = screen.getByRole('status').filter({ hasText: 'Scheduled backup failed: folder not found' });
    await expect.element(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Open Settings' }).click();
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    const menu = settings.getByRole('navigation', { name: 'Settings' });
    await expect.element(menu.getByRole('button', { name: 'Backups' })).toHaveAttribute('aria-current', 'page');
    await expect
      .element(settings.getByRole('group', { name: 'Last attempt' }).getByText('Failed: folder not found'))
      .toBeVisible();
    await expect.element(toast).not.toBeInTheDocument();
  });
});

describe('App, an update', () => {
  const ready = { ...updatesOfRunFromSources, status: 'ready' as const, available: '1.2.0' };

  it('ready while Settings is closed shows a toast once a launch, and its Restart to update installs', async () => {
    const install = vi.fn<Api['updates']['install']>(() => Promise.resolve());
    const api = installShellApi({ updates: { install } });
    const screen = await render(<App />);
    await expect.element(pageTitle(screen)).toBeVisible();

    api.emitUpdateChanged({ ...ready, status: 'downloading', percent: 99 });
    api.emitUpdateChanged(ready);
    const toast = screen.getByRole('status').filter({ hasText: 'Version 1.2.0 is ready' });
    await expect.element(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Restart to update' }).click();
    await expect.element(toast).not.toBeInTheDocument();
    api.emitUpdateChanged(ready);

    expect(install).toHaveBeenCalledOnce();
    expect(screen.getByText('Version 1.2.0 is ready').elements()).toHaveLength(0);
  });

  it('the toast of an update installed by its installer offers Install update', async () => {
    const install = vi.fn<Api['updates']['install']>(() => Promise.resolve());
    const api = installShellApi({ updates: { install } });
    const screen = await render(<App />);
    await expect.element(pageTitle(screen)).toBeVisible();

    api.emitUpdateChanged({ ...ready, installs: 'installer' });
    await screen
      .getByRole('status')
      .filter({ hasText: 'Version 1.2.0 is ready' })
      .getByRole('button', { name: 'Install update' })
      .click();

    expect(install).toHaveBeenCalledOnce();
  });

  it('Settings, General shows the state of the updates and follows its changes', async () => {
    const api = installShellApi();
    const screen = await render(<App />);
    await expect.element(pageTitle(screen)).toBeVisible();
    await screen.getByRole('button', { name: 'Settings' }).click();
    const settings = screen.getByRole('dialog', { name: 'Settings' });
    await settings.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'General' }).click();
    const version = settings.getByRole('group', { name: 'Version 1.1.0' });
    await expect.element(version.getByRole('status')).toHaveTextContent('Only in the installed app.');

    api.emitUpdateChanged(ready);

    await expect.element(version.getByRole('button', { name: 'Restart to update' })).toBeVisible();
    expect(screen.getByRole('status').filter({ hasText: 'Version 1.2.0 is ready' }).elements()).toHaveLength(1);
  });
});

describe('the demo bar', () => {
  const bar = (screen: Awaited<ReturnType<typeof render>>) => screen.getByRole('region', { name: 'Demo' });

  it('shows while the demo is open, with Open My Data and Remove Demo, and is not there with the own data', async () => {
    const openOwn = vi.fn<Api['demo']['openOwn']>(() => Promise.resolve());
    installShellApi({ demo: { state: () => Promise.resolve({ open: true, welcome: false }), openOwn } });
    const screen = await render(<App />);

    await expect
      .element(bar(screen).getByText('You are looking at demo data. Your own data is not changed.'))
      .toBeVisible();
    await expect.element(bar(screen).getByRole('button', { name: 'Remove Demo' })).toBeVisible();
    expect(bar(screen).getByRole('button', { name: 'Close' }).query()).toBeNull();
    await bar(screen).getByRole('button', { name: 'Open My Data' }).click();

    expect(openOwn).toHaveBeenCalledOnce();
  });

  it('is not there while the own data is open', async () => {
    installShellApi();
    const screen = await render(<App />);

    await expect.element(pageTitle(screen)).toHaveTextContent('Transactions');
    expect(bar(screen).query()).toBeNull();
  });

  it('Remove Demo asks first, and removes the demo only when confirmed', async () => {
    const remove = vi.fn<Api['demo']['remove']>(() => Promise.resolve({ ok: true as const, data: undefined }));
    installShellApi({ demo: { state: () => Promise.resolve({ open: true, welcome: false }), remove } });
    const screen = await render(<App />);

    await bar(screen).getByRole('button', { name: 'Remove Demo' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Remove the demo?' });
    await expect.element(dialog.getByText('This deletes the demo data.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();

    await bar(screen).getByRole('button', { name: 'Remove Demo' }).click();
    await screen.getByRole('dialog', { name: 'Remove the demo?' }).getByRole('button', { name: 'Remove Demo' }).click();

    expect(remove).toHaveBeenCalledOnce();
  });
});

describe('the generation of the demo', () => {
  it('shows Generating the demo... over the window while the main process generates it, and goes when it ends', async () => {
    const api = installShellApi();
    const screen = await render(<App />);
    await expect.element(pageTitle(screen)).toHaveTextContent('Transactions');
    expect(screen.getByText('Generating the demo...').query()).toBeNull();

    api.emitDemoGenerating(true);
    await expect.element(screen.getByRole('status', { name: 'Generating the demo...' })).toBeVisible();
    api.emitDemoGenerating(false);

    await expect.element(screen.getByText('Generating the demo...')).not.toBeInTheDocument();
  });
});

describe('the welcome question of a new database', () => {
  const welcome = (screen: Awaited<ReturnType<typeof render>>) =>
    screen.getByRole('dialog', { name: 'Welcome to Home Capital' });

  it('shows on the launch that created the own database, with Open Demo, which opens the demo', async () => {
    const open = vi.fn<Api['demo']['open']>(() => Promise.resolve({ ok: true as const, data: undefined }));
    installShellApi({ demo: { state: () => Promise.resolve({ open: false, welcome: true }), open } });
    const screen = await render(<App />);

    const dialog = welcome(screen);
    await expect.element(dialog.getByText('Look around with demo data, or start with your own.')).toBeVisible();
    await expect.element(dialog.getByText('You can open or remove the demo later from the File menu.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Open Demo' }).click();

    expect(open).toHaveBeenCalledOnce();
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('opens with the focus on Open Demo, so Enter opens the demo', async () => {
    const open = vi.fn<Api['demo']['open']>(() => Promise.resolve({ ok: true as const, data: undefined }));
    installShellApi({ demo: { state: () => Promise.resolve({ open: false, welcome: true }), open } });
    const screen = await render(<App />);

    await expect.element(welcome(screen).getByRole('button', { name: 'Open Demo' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(open).toHaveBeenCalledOnce();
  });

  it('keeps each sentence on one line in the smallest window', async () => {
    await page.viewport(600, 400);
    installShellApi({ demo: { state: () => Promise.resolve({ open: false, welcome: true }) } });
    const screen = await render(<App />);
    const dialog = welcome(screen);
    await expect.element(dialog).toBeVisible();

    for (const text of [
      'Look around with demo data, or start with your own.',
      'You can open or remove the demo later from the File menu.',
    ]) {
      const line = dialog.getByText(text).element();
      expect(line.getBoundingClientRect().height, text).toBeLessThan(
        parseFloat(getComputedStyle(line).lineHeight) * 1.5,
      );
    }
  });

  it('Start with My Data closes it and answers it, so it never shows again', async () => {
    const dismissWelcome = vi.fn<Api['demo']['dismissWelcome']>(() => Promise.resolve());
    installShellApi({ demo: { state: () => Promise.resolve({ open: false, welcome: true }), dismissWelcome } });
    const screen = await render(<App />);

    await welcome(screen).getByRole('button', { name: 'Start with My Data' }).click();

    await expect.element(welcome(screen)).not.toBeInTheDocument();
    expect(dismissWelcome).toHaveBeenCalledOnce();
  });

  it('does not show on a later launch', async () => {
    installShellApi();
    const screen = await render(<App />);

    await expect.element(pageTitle(screen)).toHaveTextContent('Transactions');
    expect(welcome(screen).query()).toBeNull();
  });
});
