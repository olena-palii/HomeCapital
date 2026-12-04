import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { TransfersPage } from '../../../src/pages/TransfersPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';
import { ACCOUNTS, CRYPTO_ACCOUNTS, KORUNA, incoming, outgoing, purchase, transfer } from './transfer-fixtures';
import type { TransferRow } from './transfer-fixtures';

/** A total of the summary: this many sides of 1700 EUR. */
const total = (count: number) => ({ totalAmount: 1700, currency: 'EUR', unconverted: 0, count });

/** A `transfers.list` that answers with these rows, counting their sides. */
const listStub = (items: TransferRow[] = [transfer(1)]) =>
  vi.fn<Api['transfers']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: {
        sent: total(items.filter((item) => item.outgoing_id !== null).length),
        received: total(items.filter((item) => item.incoming_id !== null).length),
      },
    }),
  );

/** Every currency of the backend: EUR, USD, and CZK, the first two default. */
const currencyApi = {
  list: () =>
    Promise.resolve({
      items: ['EUR', 'USD', 'CZK'].map((code, index) => ({
        id: index + 1,
        code,
        name: code,
        symbol: code,
        default: code !== 'CZK',
        priority: null,
        created_at: 0,
        updated_at: 0,
        origin: 'preloaded' as const,
      })),
      total: 3,
      totalPages: 1,
      page: 1,
      size: 3,
      defaultCount: 2,
    }),
  defaultCodes: () => Promise.resolve(['EUR', 'USD']),
};

/** Sets `window.api` with one transfer, every account, and these stubs. */
const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { ...currencyApi, ...stubs.currencies },
    accounts: { choices: () => Promise.resolve(ACCOUNTS), ...stubs.accounts },
    cryptoCurrencies: {
      list: () =>
        Promise.resolve({
          items: [
            {
              id: 1,
              code: 'BTC',
              name: 'Bitcoin',
              quantity: 0,
              transfers: 0,
              created_at: 0,
              updated_at: 0,
              origin: 'manual' as const,
            },
          ],
          total: 1,
          totalPages: 1,
          page: 1,
          size: 1000,
        }),
      ...stubs.cryptoCurrencies,
    },
    transfers: {
      list: listStub(),
      originalCurrencies: () => Promise.resolve(['EUR', 'CZK']),
      options: () => Promise.resolve(['1', '2', '4']),
      candidates: () => Promise.resolve({ ok: true as const, data: [] }),
      ...stubs.transfers,
    },
  });

/** The page for 2025 in EUR, with converted amounts unless told otherwise. */
const page = (converted = true) => (
  <TransfersPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted }} onWrite={() => {}} />
);

/** The transfers of the table test: one as received as sent, one sent only, one received later in koruna. */
const ROWS = [
  transfer(1),
  outgoing(2, { type: 'atm' }),
  transfer(3, {
    type: 'fx',
    sent_description: 'To koruna',
    received_description: 'From euro',
    received_date: '2025-03-12',
    received_amount: 2500,
    received_currency: 'CZK',
    received_converted: 99,
  }),
];

describe('Transfers page', () => {
  it('shows the type, what was sent, and what was received; Show keeps the transfers and the columns of one side', async () => {
    const list = listStub(ROWS);
    installApi({ transfers: { list } });
    const screen = await render(page());
    const table = screen.getByRole('table', { name: 'Transfers' });
    await expect.element(table.getByText('Rent')).toBeVisible();
    const headers = () =>
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent);
    const SENT = ['Sent Date', 'From Account', 'Sent Amount', 'Sent Ccy', 'Sent Description'];
    const RECEIVED = ['Received Date', 'To Account', 'Received Amount', 'Received Ccy', 'Received Description'];
    // The two sides stand value by value, so the two dates, accounts, and amounts are next to each other.
    const BOTH = [
      'Sent Date',
      'Received Date',
      'From Account',
      'To Account',
      'Sent Amount',
      'Sent Ccy',
      'Received Amount',
      'Received Ccy',
      'Sent Description',
      'Received Description',
    ];
    expect(headers()).toEqual(['Type', ...BOTH]);
    const cells = (text: string) =>
      table
        .getByRole('row')
        .filter({ hasText: text })
        .getByRole('cell')
        .elements()
        .map((cell) => cell.textContent);
    // The first cell is the checkbox of the row, the last one its edit button.
    const pick = (text: string, places: number[]) => places.map((place) => cells(text)[place]);
    expect(pick('Rent', [1, 2, 4, 6, 7, 10])).toEqual([
      'Transfer',
      '2025-03-10',
      'Monobank-Black',
      '100.00',
      'EUR',
      'Rent',
    ]);
    // The converted amount with the display currency; a side that does not exist is empty.
    expect(pick('To koruna', [3, 5, 8, 9, 11])).toEqual([
      '2025-03-12',
      'Monobank-White•• 1234',
      '99.00',
      'EUR',
      'From euro',
    ]);
    expect(cells('Withdrawn').slice(1, -1)).toEqual([
      'ATM',
      '2025-03-10',
      '',
      'Monobank-Black',
      '',
      '100.00',
      'EUR',
      '',
      '',
      'Withdrawn',
      '',
    ]);
    await expect
      .element(table.getByRole('row').filter({ hasText: 'Rent' }).getByRole('img', { name: 'Card' }))
      .toBeVisible();
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('has');

    await screen.getByRole('button', { name: 'Filters' }).click();
    const show = screen.getByRole('region', { name: 'Filters' }).getByRole('group', { name: 'Show' });
    await expect.element(show.getByRole('radio', { name: 'All' })).toBeChecked();
    await show.getByRole('radio', { name: 'Sent' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ has: 'outgoing' });
    await expect.poll(headers).toEqual(['Type', ...SENT]);
    await show.getByRole('radio', { name: 'Received' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ has: 'incoming' });
    await expect.poll(headers).toEqual(['Type', ...RECEIVED]);
    // Reset shows every transfer and every column again.
    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(headers).toEqual(['Type', ...BOTH]);
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('has');
    // A column hidden in Columns stays hidden whatever Show hides and shows.
    await screen.getByRole('button', { name: 'All columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Sent Description' }).click();
    await userEvent.keyboard('{Escape}');
    await show.getByRole('radio', { name: 'Received' }).click();
    await expect.poll(headers).toEqual(['Type', ...RECEIVED]);
    await show.getByRole('radio', { name: 'All' }).click();
    await expect.poll(headers).toEqual(['Type', ...BOTH.filter((header) => header !== 'Sent Description')]);
    await screen.unmount();

    // With original amounts each side shows what was entered, in its own currency.
    const original = await render(page(false));
    const row = original.getByRole('table', { name: 'Transfers' }).getByRole('row').filter({ hasText: 'From euro' });
    await expect.element(row.getByText('2,500.00')).toBeVisible();
    await expect.element(row.getByText('CZK', { exact: true })).toBeVisible();
  });

  it('a side in a crypto currency shows its quantity and its code, whatever the amounts toggle shows', async () => {
    for (const converted of [true, false]) {
      installApi({ transfers: { list: listStub([purchase(7)]) } });
      const screen = await render(page(converted));
      const table = screen.getByRole('table', { name: 'Transfers' });
      await expect.element(table.getByText('Bought')).toBeVisible();
      const cells = table
        .getByRole('row')
        .filter({ hasText: 'Bought' })
        .getByRole('cell')
        .elements()
        .map((cell) => cell.textContent);
      // Type, the two accounts, then the amount and the currency of each side.
      expect([1, 4, 5, 6, 7, 8, 9].map((place) => cells[place])).toEqual([
        'Crypto',
        'Binance-Euro',
        'Binance-Spot',
        '95.00',
        'EUR',
        '0.00123456',
        'BTC',
      ]);
      // A crypto account has its icon before its name.
      await expect.element(table.getByRole('img', { name: 'Crypto', exact: true })).toBeVisible();
      await screen.unmount();
    }
  });

  it('the details of a crypto transfer show its quantity and have no Split', async () => {
    await browser.viewport(1280, 800);
    installApi({ transfers: { list: listStub([purchase(7)]) } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('Bought').click();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    await expect.element(panel.getByText('0.00123456 BTC')).toBeVisible();
    await expect.element(panel.getByText('95.00 EUR')).toBeVisible();
    expect(panel.getByRole('button', { name: 'Split' }).query()).toBeNull();
    expect(panel.getByRole('button', { name: 'Link' }).query()).toBeNull();
    await expect.element(panel.getByRole('button', { name: 'Edit' })).toBeVisible();
    await browser.viewport(414, 896);
  });

  it('the Type and Account Type filters offer Crypto, and the Currency filter the crypto currencies of the transfers', async () => {
    const list = listStub([purchase(7)]);
    installApi({
      accounts: { choices: () => Promise.resolve(CRYPTO_ACCOUNTS) },
      transfers: {
        list,
        originalCurrencies: () => Promise.resolve(['EUR', 'BTC']),
        options: () => Promise.resolve(['5', '6']),
      },
    });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });

    await panel.getByRole('group', { name: 'Type' }).getByRole('button', { name: 'Crypto' }).click();
    await panel.getByRole('group', { name: 'Account Type' }).getByRole('button', { name: 'Crypto' }).click();
    await panel.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'BTC' }).click();

    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({ type: ['crypto'], account_type: ['crypto'], currencies: ['BTC'] });
  });

  it('shows Total Sent with the outgoing transfers and Total Received with the incoming ones', async () => {
    installApi({ transfers: { list: listStub([transfer(1), outgoing(2)]) } });
    const screen = await render(page());
    await expect.element(screen.getByText('Total Sent')).toBeVisible();
    await expect.element(screen.getByText('2 outgoing transfers', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Total Received')).toBeVisible();
    await expect.element(screen.getByText('1 incoming transfer', { exact: true })).toBeVisible();
  });

  it('the filters Type, Institutions, Account Type, Accounts, Link Status, and Currency send their values', async () => {
    const list = listStub();
    installApi({ transfers: { list } });
    const screen = await render(page());
    await expect
      .poll(() => list.mock.lastCall?.[0])
      .toMatchObject({
        date_from: '2025-01-01',
        date_to: '2025-12-31',
        currency: 'EUR',
      });
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });

    const type = panel.getByRole('group', { name: 'Type' });
    await type.getByRole('button', { name: 'ATM' }).click();
    await type.getByRole('button', { name: 'FX' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ type: ['atm', 'fx'] });

    // The institutions of the accounts of the transfers, Cash first; an institution narrows the accounts offered.
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Cash' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [0] });
    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Cash - Wallet' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Monobank - Black' }).query()).toBeNull();
    await userEvent.keyboard('{Escape}');
    await panel.getByRole('group', { name: 'Institutions' }).getByRole('combobox').click();
    await screen.getByRole('option', { name: 'Cash' }).click();
    await userEvent.keyboard('{Escape}');
    await panel.getByRole('group', { name: 'Account Type' }).getByRole('button', { name: 'Card' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [], account_type: ['card'] });
    await panel.getByRole('group', { name: 'Account Type' }).getByRole('button', { name: 'Card' }).click();

    // The accounts of the transfers; Koruna has none.
    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Cash - Wallet' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Monobank - Koruna CZK' }).query()).toBeNull();
    await screen.getByRole('option', { name: 'Monobank - Black' }).click();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ account_id: [1] });
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('sides');

    await panel.getByRole('group', { name: 'Link Status' }).getByRole('radio', { name: 'Unlinked' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ sides: 'one' });

    await panel.getByRole('group', { name: 'Currency' }).getByRole('button', { name: 'CZK' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ currencies: ['CZK'] });
  });

  it('the Amount filter stands before Currency and sends amount_range', async () => {
    const list = listStub();
    installApi({ transfers: { list } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Filters' }).click();
    const panel = screen.getByRole('region', { name: 'Filters' });
    await expect.element(panel.getByRole('group', { name: 'Currency' })).toBeVisible();

    const titles = panel
      .getByRole('group')
      .elements()
      .map((group) => group.getAttribute('aria-labelledby'))
      .map((id) => (id ? document.getElementById(id)?.textContent : null));
    expect(titles.indexOf('Amount') + 1).toBe(titles.indexOf('Currency'));
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('amount_range');
    await panel.getByRole('textbox', { name: 'Amount from' }).fill('100');

    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ amount_range: { from: 100 } });
  });

  it('Add opens the dialog of a transfer, and Save sends ids and amounts as numbers and a blank value as none', async () => {
    const create = vi.fn<Api['transfers']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ transfers: { create } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Transfer' });
    const pick = async (card: string, option: string) => {
      await dialog.getByRole('region', { name: card }).getByRole('combobox', { name: 'Account *' }).click();
      await screen.getByRole('option', { name: option }).click();
    };
    await pick('From · Sender', 'Monobank - Black');
    await pick('To · Recipient', 'Monobank - Koruna CZK');
    await dialog.getByRole('textbox', { name: 'Sent Amount *' }).fill('100.5');
    await dialog.getByRole('textbox', { name: 'Received Amount *' }).fill('2500');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => create.mock.calls.length).toBe(1);
    expect(create.mock.calls[0][0]).toMatchObject({
      type: 'fx',
      from_account_id: 1,
      sent_amount: 100.5,
      sent_currency: 'EUR',
      sent_description: null,
      to_account_id: 3,
      received_amount: 2500,
      received_currency: 'CZK',
      received_description: null,
    });
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it('Edit opens the dialog with the sides and the values of the transfer', async () => {
    const update = vi.fn<Api['transfers']['update']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ transfers: { list: listStub([outgoing(2)]), update } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByRole('button', { name: 'Edit' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Edit Transfer' });
    await expect.element(dialog.getByRole('radio', { name: 'Sent only' })).toBeChecked();
    await expect.element(dialog.getByRole('textbox', { name: 'Sent Amount *' })).toHaveValue('100');
    expect(dialog.getByRole('region', { name: 'To · Recipient' }).query()).toBeNull();
    await dialog.getByRole('textbox', { name: 'Description' }).fill('Cash out');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => update.mock.calls.length).toBe(1);
    expect(update.mock.calls[0]).toMatchObject([
      2,
      {
        from_account_id: 1,
        sent_amount: 100,
        sent_description: 'Cash out',
        to_account_id: null,
        received_amount: null,
      },
    ]);
  });
});

describe('Transfers page Bulk Update', () => {
  it('offers Type, From Account, and To Account, and shows Cannot Update with the count of the transfers kept', async () => {
    const batchUpdate = vi.fn<Api['transfers']['batchUpdate']>(() =>
      Promise.resolve({ ok: true as const, data: { updated: 1, rejected: 2 } }),
    );
    const batchValues = () => Promise.resolve({ ok: true as const, data: { type: 'transfer' } });
    installApi({ transfers: { list: listStub(ROWS), batchUpdate, batchValues } });
    const screen = await render(page());
    await expect.element(screen.getByText('Rent')).toBeVisible();
    await screen.getByRole('checkbox', { name: 'Select all rows' }).click();
    await screen.getByRole('button', { name: 'Update' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Bulk Update' });
    const offered = dialog
      .getByRole('checkbox')
      .elements()
      .map((box) => box.closest('span')?.textContent);
    expect(offered).toEqual(['Type', 'From Account', 'To Account']);
    await dialog.getByRole('checkbox', { name: 'Update From Account' }).click();
    await dialog.getByRole('combobox', { name: 'From Account' }).click();
    await screen.getByRole('option', { name: /White/ }).click();
    await dialog.getByRole('button', { name: 'Update' }).click();

    await expect.poll(() => batchUpdate.mock.calls.length).toBe(1);
    expect(batchUpdate.mock.calls[0][1]).toEqual({ from_account_id: 2 });
    const alert = screen.getByRole('dialog', { name: 'Cannot Update' });
    await expect
      .element(
        alert.getByText(
          'Cannot update 2 transfers: the change breaks a rule of a transfer, or the transfer has no such side.',
        ),
      )
      .toBeVisible();
    await alert.getByRole('button', { name: 'OK' }).click();
    await expect.element(alert).not.toBeInTheDocument();
  });
});

describe('Transfers page details', () => {
  it('lists each side as a group with a line between them, numbers and dates in the numeric font, and Linked', async () => {
    installApi({ transfers: { list: listStub(ROWS) } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('To koruna').click();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    await expect.element(panel.getByText('Linked', { exact: true })).toBeVisible();
    const names = panel
      .getByRole('term')
      .elements()
      .map((term) => term.textContent);
    expect(names).toEqual([
      'Type',
      'From Institution',
      'From Account',
      'Sent Amount',
      'Sent Date',
      'Sent Description',
      'To Institution',
      'To Account',
      'Received Amount',
      'Received Date',
      'Received Description',
    ]);
    expect(panel.getByRole('separator').elements()).toHaveLength(1);
    for (const text of ['100.00 EUR', '2,500.00 CZK', '2025-03-12'])
      expect(panel.getByText(text, { exact: true }).element().className).toContain('font-numeric');
    await expect.element(panel.getByText('White •• 1234')).toBeVisible();
    expect(panel.getByRole('region', { name: 'Other Side' }).query()).toBeNull();
  });

  it('a description that is not set keeps its row in the details, with the dash of an empty value', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('Rent').click();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    await expect.element(panel.getByText('Sent Description')).toBeVisible();
    await expect.element(panel.getByText('Received Description')).toBeVisible();
    await expect.element(panel.getByText('\u2014', { exact: true })).toBeVisible();
  });

  it('a transfer with one side is Unlinked; Link opens Link Transfer, which searches and merges, and the table reloads', async () => {
    const list = listStub([outgoing(1)]);
    const candidate = incoming(7, {
      date: '2025-03-12',
      received_date: '2025-03-12',
      received_amount: 2500,
      received_currency: 'CZK',
      received_description: 'A very long description of the money that arrived on the koruna account',
      to: KORUNA,
    });
    const found = { ...candidate, approx_amount: 99.5 };
    const candidates = vi.fn<Api['transfers']['candidates']>((_id, search) =>
      Promise.resolve({ ok: true as const, data: search === 'nothing' ? [] : [found] }),
    );
    const merge = vi.fn<Api['transfers']['merge']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ transfers: { list, candidates, merge } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('Withdrawn').click();

    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    await expect.element(panel.getByText('Unlinked', { exact: true })).toBeVisible();
    // One side has no line between sides.
    expect(panel.getByRole('separator').elements()).toHaveLength(0);
    expect(panel.getByRole('button', { name: 'Split' }).query()).toBeNull();
    await panel.getByRole('button', { name: 'Link' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Link Transfer' });
    // The transfer itself stands above the search, as a card of the list.
    const own = dialog.getByRole('list', { name: 'This transfer' }).getByRole('listitem');
    await expect.element(own.getByText('This transfer')).toBeVisible();
    await expect.element(own.getByText('Black', { exact: true })).toBeVisible();
    await expect.element(own.getByText('100.00 EUR')).toBeVisible();
    await expect.element(own.getByText('Withdrawn')).toBeVisible();
    expect(own.getByRole('button').query()).toBeNull();

    const item = dialog.getByRole('list', { name: 'Matching transfers' }).getByRole('listitem');
    await expect.element(item.getByText('2,500.00 CZK')).toBeVisible();
    // An amount in another currency also stands in the currency of this transfer.
    await expect.element(item.getByText('\u2248 99.50 EUR')).toBeVisible();
    expect(own.getByText('\u2248').query()).toBeNull();
    // The account names the card; the description stands whole under its values.
    await expect.element(item.getByText('Koruna', { exact: true })).toBeVisible();
    await expect.element(item.getByText('2025-03-12')).toBeVisible();
    await expect
      .element(item.getByText('A very long description of the money that arrived on the koruna account'))
      .toBeVisible();
    expect(candidates).toHaveBeenLastCalledWith(1, '');

    // Typing asks once, after the last keystroke.
    candidates.mockClear();
    await userEvent.type(dialog.getByRole('textbox', { name: 'Search' }), 'nothing');
    await expect.element(dialog.getByText('No matching transfers')).toBeVisible();
    expect(candidates.mock.calls).toEqual([[1, 'nothing']]);
    // Why the candidates could not be found stands in place of "No matching transfers".
    candidates.mockResolvedValueOnce({ ok: false, issues: [{ message: 'Not found id=1' }] });
    await dialog.getByRole('textbox', { name: 'Search' }).fill('gone');
    await expect.element(dialog.getByText('Not found id=1')).toBeVisible();
    expect(dialog.getByText('No matching transfers').query()).toBeNull();
    await dialog.getByRole('textbox', { name: 'Search' }).fill('koruna');
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Merge' }).click();

    await expect.poll(() => merge.mock.calls).toEqual([[1, 7]]);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('in a high window This transfer and the search stay in place over a long list; in a low one they scroll with it', async () => {
    const found = Array.from({ length: 12 }, (_, index) => ({ ...incoming(10 + index), approx_amount: null }));
    const candidates = vi.fn<Api['transfers']['candidates']>(() => Promise.resolve({ ok: true as const, data: found }));
    for (const [height, pinned] of [
      [800, true],
      [400, false],
    ] as const) {
      await browser.viewport(414, height);
      installApi({ transfers: { list: listStub([outgoing(1)]), candidates } });
      const screen = await render(page());
      await screen.getByRole('table', { name: 'Transfers' }).getByText('Withdrawn').click();
      await screen
        .getByRole('complementary', { name: 'Transfer Details' })
        .getByRole('button', { name: 'Link' })
        .click();
      const dialog = screen.getByRole('dialog', { name: 'Link Transfer' });
      const own = dialog.getByRole('list', { name: 'This transfer' });
      const items = dialog.getByRole('list', { name: 'Matching transfers' }).getByRole('listitem');
      await expect.poll(() => items.elements().length).toBe(12);
      const top = own.element().getBoundingClientRect().top;
      // The list starts under the search, not behind it.
      const header = own.element().parentElement as HTMLElement;
      const first = items.first().element().getBoundingClientRect().top;
      expect(first).toBeGreaterThanOrEqual(header.getBoundingClientRect().bottom);
      items.last().element().scrollIntoView();
      const moved = top - own.element().getBoundingClientRect().top;
      if (pinned) expect(moved).toBe(0);
      else expect(moved).toBeGreaterThan(100);
      await screen.unmount();
    }
    await browser.viewport(414, 896);
  });

  it('a transfer with both sides is split from Split, and the table reloads', async () => {
    const list = listStub();
    const split = vi.fn<Api['transfers']['split']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ transfers: { list, split } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('Rent').click();

    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    expect(panel.getByRole('button', { name: 'Link' }).query()).toBeNull();
    await panel.getByRole('button', { name: 'Split' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Split Transfer' });
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(split).not.toHaveBeenCalled();

    await panel.getByRole('button', { name: 'Split' }).click();
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Split' }).click();
    await expect.poll(() => split.mock.calls).toEqual([[1]]);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('a split that fails shows why and keeps the dialog', async () => {
    const split = vi.fn<Api['transfers']['split']>(() =>
      Promise.resolve({ ok: false as const, issues: [{ message: 'Transfer has one side' }] }),
    );
    installApi({ transfers: { split } });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('Rent').click();
    await screen
      .getByRole('complementary', { name: 'Transfer Details' })
      .getByRole('button', { name: 'Split' })
      .click();
    const dialog = screen.getByRole('dialog', { name: 'Split Transfer' });
    await dialog.getByRole('button', { name: 'Split' }).click();
    await expect.element(dialog.getByRole('alert')).toHaveTextContent('Transfer has one side');
  });
});

describe('Transfers page import', () => {
  /** Opens the import wizard on a file with these lines. */
  const openWizard = async (lines: string[]) => {
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File([`${lines.join('\n')}\n`], 'transfers.csv', { type: 'text/csv' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    const map = async (field: string, column: string) => {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await screen.getByRole('option', { name: column }).click();
    };
    const mode = wizard.getByRole('group', { name: 'Mode' });
    return { screen, wizard, map, mode };
  };

  it('a file with no known columns opens in One side, which asks for an account, a date, an amount, and a currency in one message', async () => {
    installApi();
    const { wizard, map, mode } = await openWizard(['Bank,When,Sum,Money', 'Monobank,2026-03-10,10,UAH']);

    await expect.element(mode.getByRole('radio', { name: 'One side' })).toHaveAttribute('aria-checked', 'true');
    await expect.element(wizard.getByText('Please map: account, date, amount, currency')).toBeVisible();
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Sent Date', exact: true }))
      .not.toBeInTheDocument();
    await expect.element(wizard.getByRole('button', { name: 'Swap' })).not.toBeInTheDocument();
    await map('Institution', 'Bank');
    await map('Amount', 'Sum');
    await expect.element(wizard.getByText('Please map: date, currency')).toBeVisible();
    await map('Date', 'When');
    await map('Currency', 'Money');
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
  });

  it('Both sides lists the fields of each side under Sent and Received, and one side of them is enough', async () => {
    installApi();
    const { wizard, map, mode } = await openWizard(['Bank,When,Sum,Money', 'Monobank,2026-03-10,10,UAH']);
    await mode.getByRole('radio', { name: 'Both sides' }).click();

    const received = wizard.getByRole('region', { name: 'Received' });
    await expect.element(wizard.getByRole('region', { name: 'Sent' }).getByText('From Institution')).toBeVisible();
    await expect.element(received.getByText('Received Amount')).toBeVisible();
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Direction', exact: true }))
      .not.toBeInTheDocument();
    await expect.element(wizard.getByText('Please map: account, date, amount, currency')).toBeVisible();
    await map('To Institution', 'Bank');
    await map('Received Amount', 'Sum');
    await map('Received Currency', 'Money');
    await expect.element(wizard.getByText('Please map: date')).toBeVisible();
    await map('Received Date', 'When');
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
  });

  it('a file exported from the page opens in Both sides; Swap exchanges the columns of the two sides', async () => {
    const run = vi.fn<Api['transfers']['import']>(() =>
      Promise.resolve({
        imported: 1,
        updated: 0,
        duplicates: 0,
        duplicateRows: [],
        failed: 0,
        failedRows: [],
        dateFormat: 'YYYY-MM-DD',
        numberFormat: { decimal: '.', group: '' },
        created: {},
      }),
    );
    installApi({ transfers: { import: run } });
    const { wizard, mode } = await openWizard([
      'Sent Date,From Account Name,Sent Amount,Sent Currency,To Account Name',
      '2026-03-10,Black,10,EUR,Savings',
    ]);

    await expect.element(mode.getByRole('radio', { name: 'Both sides' })).toHaveAttribute('aria-checked', 'true');
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    await wizard.getByRole('button', { name: 'Swap' }).click();
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Received Amount', exact: true }))
      .toHaveTextContent('Sent Amount');
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for From Account Name', exact: true }))
      .toHaveTextContent('To Account Name');

    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => run.mock.calls.length).toBe(1);
    expect(run.mock.calls[0][1]).toEqual({
      columns: {
        'Sent Date': 'received_date',
        'From Account Name': 'to_account',
        'Sent Amount': 'received_amount',
        'Sent Currency': 'received_currency',
        'To Account Name': 'from_account',
      },
    });
  });

  it('another mode drops the columns of the fields it does not show and maps its own by name', async () => {
    installApi();
    const { wizard, mode } = await openWizard(['Date,Amount,Sent Amount', '2026-03-10,-250,250']);

    await expect.element(mode.getByRole('radio', { name: 'One side' })).toHaveAttribute('aria-checked', 'true');
    await mode.getByRole('radio', { name: 'Both sides' }).click();
    await expect
      .element(wizard.getByRole('combobox', { name: 'Column for Sent Amount', exact: true }))
      .toHaveTextContent('Sent Amount');
    await expect.element(wizard.getByText('Not imported: Date, Amount')).toBeVisible();
  });

  it('a statement is mapped by its plain columns, with a direction set by hand and the sign of its amount', async () => {
    const run = vi.fn<Api['transfers']['import']>(() =>
      Promise.resolve({
        imported: 1,
        updated: 0,
        duplicates: 0,
        duplicateRows: [],
        failed: 0,
        failedRows: [],
        dateFormat: 'YYYY-MM-DD',
        numberFormat: { decimal: '.', group: '' },
        created: {},
      }),
    );
    installApi({ transfers: { import: run } });
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Date,Amount,Currency,Account Name\n2026-03-10,-250,EUR,Black\n'], 'statement.csv', {
      type: 'text/csv',
    });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    // The plain columns of a statement are mapped by their names.
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
    await expect.element(wizard.getByRole('combobox', { name: 'Column for Direction', exact: true })).toBeVisible();

    await wizard.getByRole('button', { name: 'Next' }).click();
    // The Filter step offers what to do with the sign of the amount.
    await expect.element(wizard.getByRole('combobox', { name: 'Amount' })).toBeVisible();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('button', { name: 'Import' }).click();
    await expect.poll(() => run.mock.calls.length).toBe(1);
    expect(run.mock.calls[0][1]).toMatchObject({
      columns: { Date: 'date', Amount: 'amount', Currency: 'amount_currency', 'Account Name': 'account' },
    });
  });

  it('a value set by hand for a row of a statement is a currency dropdown, an amount field, and a date picker', async () => {
    installApi();
    const screen = await render(page());
    await screen.getByRole('button', { name: 'Import CSV' }).click();
    const wizard = screen.getByRole('dialog', { name: 'Import from CSV' });
    const file = new File(['Account Name\nBlack\n'], 'statement.csv', { type: 'text/csv' });
    await userEvent.upload(wizard.getByLabelText('CSV file'), file);
    const setValue = async (field: string) => {
      await wizard.getByRole('combobox', { name: `Column for ${field}`, exact: true }).click();
      await screen.getByRole('option', { name: 'Set a value' }).click();
      return wizard.getByRole('group', { name: `Value for ${field}` });
    };
    const currency = await setValue('Currency');
    await currency.getByRole('combobox', { name: 'Currency' }).click();
    await screen.getByRole('option', { name: /USD/ }).click();
    const amount = await setValue('Amount');
    await amount.getByRole('textbox', { name: 'Amount' }).fill('12x.5');
    await expect.element(amount.getByRole('textbox', { name: 'Amount' })).toHaveValue('12.5');
    const date = await setValue('Date');
    await expect.element(date.getByRole('button', { name: /calendar|date/i })).toBeVisible();
    await expect.element(wizard.getByText('All required fields are mapped')).toBeVisible();
  });
});

describe('Transfers page fees', () => {
  const commission = {
    kind: 'commission' as const,
    id: 5,
    date: '2025-03-10',
    original_amount: 5,
    original_currency: 'EUR',
    type: 'banking',
    description: 'SWIFT fee',
    follows: false,
    external: false,
  };
  const hidden = {
    kind: 'hidden' as const,
    id: null,
    date: '2025-03-12',
    original_amount: 7,
    original_currency: 'CZK',
    type: null,
    description: null,
    follows: false,
    external: false,
  };
  const feesOf = (items: (typeof commission | typeof hidden)[], percent: number | null) =>
    vi.fn<Api['fees']['of']>(() => Promise.resolve({ ok: true, data: { items, percent } }));
  /** Opens the details of the transfer to koruna. */
  const openDetails = async () => {
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('To koruna').click();
    return {
      screen,
      fees: screen.getByRole('complementary', { name: 'Transfer Details' }).getByRole('region', { name: 'Fees' }),
    };
  };

  it('the details show the fees of the transfer, asked for in the currency of the header, with the percent in the title', async () => {
    const of = feesOf([commission, hidden], 1.4);
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of } });
    const { fees } = await openDetails();

    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (1.4%)');
    await expect.element(fees.getByRole('listitem').nth(0)).toHaveTextContent('CommissionBanking2025-03-105.00 EUR');
    await expect.element(fees.getByRole('listitem').nth(1)).toHaveTextContent('Hidden fee2025-03-127.00 CZK');
    expect(of).toHaveBeenCalledWith('transfers', 3, 'EUR');
  });

  it('Commission opens the chooser of the commissions linked to nothing, links the ticked ones, and loads the fees again', async () => {
    const of = feesOf([], null);
    const candidates = vi.fn<Api['fees']['candidates']>(() =>
      Promise.resolve({ ok: true, data: [commission, { ...commission, id: 6, original_amount: 2 }] }),
    );
    const link = vi.fn<Api['fees']['link']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of, candidates, link } });
    const { screen, fees } = await openDetails();
    await expect.element(fees.getByText('No fees')).toBeVisible();

    await fees.getByRole('button', { name: 'Commission' }).click();
    const chooser = screen.getByRole('dialog', { name: 'Add Commission' });
    await chooser.getByRole('checkbox', { name: '2025-03-10 2.00 EUR' }).click();
    of.mockImplementation(() => Promise.resolve({ ok: true, data: { items: [commission], percent: 2 } }));
    await chooser.getByRole('button', { name: 'Add', exact: true }).click();

    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (2.0%)');
    expect(candidates).toHaveBeenCalledWith('commissions', 'transfers', 3, '');
    expect(link).toHaveBeenCalledExactlyOnceWith('commissions', [6], 'transfers', 3);
    expect(chooser.query()).toBeNull();
  });

  it('Tax opens the chooser of taxes', async () => {
    const candidates = vi.fn<Api['fees']['candidates']>(() => Promise.resolve({ ok: true, data: [] }));
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of: feesOf([], null), candidates } });
    const { screen, fees } = await openDetails();

    await fees.getByRole('button', { name: 'Tax' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Add Tax' }).getByText('No matching taxes')).toBeVisible();
    expect(candidates).toHaveBeenCalledWith('taxes', 'transfers', 3, '');
  });

  it('the remove button of a line asks first, and Remove unlinks the fee; Cancel keeps it', async () => {
    const of = feesOf([commission, hidden], 1.4);
    const unlink = vi.fn<Api['fees']['unlink']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of, unlink } });
    const { screen, fees } = await openDetails();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Remove Fee' });
    await expect
      .element(confirm.getByText(/from this transfer/))
      .toHaveTextContent(
        'Remove Commission 5.00 EUR from this transfer? The commission stays in Commissions, linked to nothing.',
      );
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect(unlink).not.toHaveBeenCalled();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    of.mockImplementation(() => Promise.resolve({ ok: true, data: { items: [hidden], percent: 0.3 } }));
    await screen.getByRole('dialog', { name: 'Remove Fee' }).getByRole('button', { name: 'Remove' }).click();

    await expect.element(fees.getByRole('heading')).toHaveTextContent('Fees (0.3%)');
    expect(unlink).toHaveBeenCalledExactlyOnceWith('commissions', [5]);
    expect(fees.getByRole('button', { name: /^Remove/ }).elements()).toHaveLength(0);
  });

  it('a failed removal shows why, and the next Remove Fee opens without that message', async () => {
    const unlink = vi.fn<Api['fees']['unlink']>(() =>
      Promise.resolve({ ok: false, issues: [{ message: 'Not found id=5' }] }),
    );
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of: feesOf([commission], 1), unlink } });
    const { screen, fees } = await openDetails();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Remove Fee' });
    await confirm.getByRole('button', { name: 'Remove' }).click();
    await expect.element(confirm.getByText('Not found id=5')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    await expect.element(confirm.getByText(/from this transfer/)).toBeVisible();
    expect(confirm.getByText('Not found id=5').elements()).toHaveLength(0);
  });

  it('Confirm Deletion ignores the fees of a record asked for before: a late answer does not change the note', async () => {
    let answer: (counts: { commissions: number; taxes: number }) => void = () => {};
    const counts = vi.fn<Api['fees']['counts']>((_table, selection) =>
      (selection as number[])[0] === 3
        ? new Promise((resolve) => {
            answer = resolve;
          })
        : Promise.resolve({ commissions: 0, taxes: 0 }),
    );
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of: feesOf([], null), counts } });
    const { screen } = await openDetails();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });

    // The transfer to koruna is asked for first, and its answer is late.
    await panel.getByRole('button', { name: 'Delete' }).click();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    // Up shows the transfer before it in the panel.
    await userEvent.keyboard('{ArrowUp}');
    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => counts.mock.calls.length).toBe(2);
    expect(counts.mock.calls[1][1]).toEqual([2]);
    answer({ commissions: 2, taxes: 1 });

    await expect.element(confirm.getByText(/cannot be undone/)).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(confirm.getByText(/linked to nothing/).elements()).toHaveLength(0);
  });

  it('Add Transfer and Edit Transfer have nothing about fees', async () => {
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of: feesOf([commission], 1) } });
    const { screen } = await openDetails();

    await screen.getByRole('complementary', { name: 'Transfer Details' }).getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Transfer' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText(/Fees|Commission|Tax/).elements()).toHaveLength(0);
  });

  it('Confirm Deletion says how many commissions and taxes of the transfer stay; nothing of them without fees', async () => {
    const counts = vi.fn<Api['fees']['counts']>(() => Promise.resolve({ commissions: 2, taxes: 1 }));
    installApi({ transfers: { list: listStub(ROWS) }, fees: { of: feesOf([], null), counts } });
    const { screen } = await openDetails();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });

    await panel.getByRole('button', { name: 'Delete' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect
      .element(confirm.getByText('2 commissions and 1 tax charged on it will stay, linked to nothing.'))
      .toBeVisible();
    expect(counts).toHaveBeenCalledExactlyOnceWith('transfers', [3]);
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    counts.mockImplementation(() => Promise.resolve({ commissions: 0, taxes: 0 }));
    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect.element(confirm.getByText(/cannot be undone/)).toBeVisible();
    expect(confirm.getByText(/linked to nothing/).elements()).toHaveLength(0);
  });
});
