import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { page as browser, userEvent } from 'vitest/browser';
import type { Api } from '@ipc/contract';
import { TransfersPage } from '../../../src/pages/TransfersPage';
import { installFakeApi } from '../fake-api';
import type { ApiStubs } from '../fake-api';
import {
  ACCOUNTS_IN_CHOICES_ORDER_CASH_FIRST,
  KORUNA,
  incomingOnly,
  outgoingOnly,
  transfer,
} from './transfer-fixtures';
import type { TransferRow } from './transfer-fixtures';

const sidesOf1700Eur = (count: number) => ({ totalAmount: 1700, currency: 'EUR', unconverted: 0, count });

const recordingList = (items: TransferRow[] = [transfer(1)]) =>
  vi.fn<Api['transfers']['list']>(() =>
    Promise.resolve({
      items,
      total: items.length,
      totalPages: 1,
      page: 1,
      size: 10,
      summary: {
        sent: sidesOf1700Eur(items.filter((item) => item.outgoing_id !== null).length),
        received: sidesOf1700Eur(items.filter((item) => item.incoming_id !== null).length),
      },
    }),
  );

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

const installApi = (stubs: ApiStubs = {}) =>
  installFakeApi({
    ...stubs,
    currencies: { ...currencyApi, ...stubs.currencies },
    accounts: { choices: () => Promise.resolve(ACCOUNTS_IN_CHOICES_ORDER_CASH_FIRST), ...stubs.accounts },
    transfers: {
      list: recordingList(),
      originalCurrencies: () => Promise.resolve(['EUR', 'CZK']),
      options: () => Promise.resolve(['1', '2', '4']),
      candidates: () => Promise.resolve({ ok: true as const, data: [] }),
      ...stubs.transfers,
    },
  });

const page = (converted = true) => (
  <TransfersPage scope={{ year: 2025, currency: 'EUR', currencySymbol: '€', converted }} onWrite={() => {}} />
);

const ROWS = [
  transfer(1),
  outgoingOnly(2, { type: 'atm' }),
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

const SENT = ['Sent Date', 'From Account', 'Sent Amount', 'Sent Ccy', 'Sent Description'];
const RECEIVED = ['Received Date', 'To Account', 'Received Amount', 'Received Ccy', 'Received Description'];
const BOTH_SIDES_VALUE_BY_VALUE = [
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

const renderTable = async () => {
  const list = recordingList(ROWS);
  installApi({ transfers: { list } });
  const screen = await render(page());
  const table = screen.getByRole('table', { name: 'Transfers' });
  await expect.element(table.getByText('Rent')).toBeVisible();
  const headers = () =>
    table
      .getByRole('columnheader')
      .elements()
      .map((header) => header.textContent);
  const cells = (text: string) =>
    table
      .getByRole('row')
      .filter({ hasText: text })
      .getByRole('cell')
      .elements()
      .map((cell) => cell.textContent);
  const openShow = async () => {
    await screen.getByRole('button', { name: 'Filters' }).click();
    return screen.getByRole('region', { name: 'Filters' }).getByRole('group', { name: 'Show' });
  };
  return { list, screen, headers, cells, openShow };
};

describe('Transfers page', () => {
  it('shows the type, then the two sides value by value, so the two dates, accounts, and amounts are next to each other', async () => {
    const { list, headers } = await renderTable();
    expect(headers()).toEqual(['Type', ...BOTH_SIDES_VALUE_BY_VALUE]);
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('has');
  });

  it('a row shows what was sent and what was received, between its checkbox and its edit button', async () => {
    const { cells } = await renderTable();
    const cellsAt = (text: string, places: number[]) => places.map((place) => cells(text)[place]);
    expect(cellsAt('Rent', [1, 2, 4, 6, 7, 10])).toEqual([
      'Transfer',
      '2025-03-10',
      'Monobank-Black',
      '100.00',
      'EUR',
      'Rent',
    ]);
    const betweenCheckboxAndEditButton = cells('Withdrawn').slice(1, -1);
    expect(betweenCheckboxAndEditButton).toEqual([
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
  });

  it('a received side shows the converted amount with the display currency, and a side that does not exist is empty', async () => {
    const { cells } = await renderTable();
    expect([3, 5, 8, 9, 11].map((place) => cells('To koruna')[place])).toEqual([
      '2025-03-12',
      'Monobank-White26••••1234',
      '99.00',
      'EUR',
      'From euro',
    ]);
  });

  it('Show keeps the transfers and the columns of one side, and Reset shows every transfer and every column again', async () => {
    const { list, screen, headers, openShow } = await renderTable();
    const show = await openShow();
    await expect.element(show.getByRole('radio', { name: 'All' })).toBeChecked();
    await show.getByRole('radio', { name: 'Sent' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ has: 'outgoing' });
    await expect.poll(headers).toEqual(['Type', ...SENT]);
    await show.getByRole('radio', { name: 'Received' }).click();
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ has: 'incoming' });
    await expect.poll(headers).toEqual(['Type', ...RECEIVED]);

    await screen.getByRole('button', { name: 'Reset' }).click();
    await expect.poll(headers).toEqual(['Type', ...BOTH_SIDES_VALUE_BY_VALUE]);
    expect(list.mock.lastCall?.[0]).not.toHaveProperty('has');
  });

  it('a column hidden in Columns stays hidden whatever Show hides and shows', async () => {
    const { screen, headers, openShow } = await renderTable();
    const show = await openShow();
    await screen.getByRole('button', { name: 'Default columns' }).click();
    await screen.getByRole('menuitemcheckbox', { name: 'Sent Description' }).click();
    await userEvent.keyboard('{Escape}');
    await show.getByRole('radio', { name: 'Received' }).click();
    await expect.poll(headers).toEqual(['Type', ...RECEIVED]);
    await show.getByRole('radio', { name: 'All' }).click();
    await expect
      .poll(headers)
      .toEqual(['Type', ...BOTH_SIDES_VALUE_BY_VALUE.filter((header) => header !== 'Sent Description')]);
  });

  it('with original amounts each side shows what was entered, in its own currency', async () => {
    installApi({ transfers: { list: recordingList(ROWS) } });
    const original = await render(page(false));
    const row = original.getByRole('table', { name: 'Transfers' }).getByRole('row').filter({ hasText: 'From euro' });
    await expect.element(row.getByText('2,500.00')).toBeVisible();
    await expect.element(row.getByText('CZK', { exact: true })).toBeVisible();
  });

  it('shows Total Sent with the outgoing transfers and Total Received with the incoming ones', async () => {
    installApi({ transfers: { list: recordingList([transfer(1), outgoingOnly(2)]) } });
    const screen = await render(page());
    await expect.element(screen.getByText('Total Sent')).toBeVisible();
    await expect.element(screen.getByText('2 outgoing transfers', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('Total Received')).toBeVisible();
    await expect.element(screen.getByText('1 incoming transfer', { exact: true })).toBeVisible();
  });

  it('the filters Type, Institutions, Accounts, Link Status, and Currency send their values; Institutions offers those of the accounts of the transfers and narrows the accounts offered, and Accounts offers only accounts with transfers', async () => {
    const list = recordingList();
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
    await expect.poll(() => list.mock.lastCall?.[0]).toMatchObject({ institution_id: [] });
    expect(panel.getByRole('group', { name: 'Account Type' }).query()).toBeNull();

    await panel.getByRole('group', { name: 'Accounts' }).getByRole('combobox').click();
    await expect.element(screen.getByRole('option', { name: 'Cash - Wallet' })).toBeVisible();
    const korunaWithoutTransfers = screen.getByRole('option', { name: 'Monobank - Koruna CZK' });
    expect(korunaWithoutTransfers.query()).toBeNull();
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
    const list = recordingList();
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
    installApi({ transfers: { list: recordingList([outgoingOnly(2)]), update } });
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
    installApi({ transfers: { list: recordingList(ROWS), batchUpdate, batchValues } });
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
    installApi({ transfers: { list: recordingList(ROWS) } });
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
    await expect.element(panel.getByText('White 26••••1234')).toBeVisible();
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

  const LONG_DESCRIPTION = 'A very long description of the money that arrived on the koruna account';
  const openLinkTransfer = async () => {
    const list = recordingList([outgoingOnly(1)]);
    const candidate = incomingOnly(7, {
      date: '2025-03-12',
      received_date: '2025-03-12',
      received_amount: 2500,
      received_currency: 'CZK',
      received_description: LONG_DESCRIPTION,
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
    return { list, candidates, merge, screen, panel };
  };
  const linkDialog = async () => {
    const opened = await openLinkTransfer();
    await opened.panel.getByRole('button', { name: 'Link' }).click();
    const dialog = opened.screen.getByRole('dialog', { name: 'Link Transfer' });
    const own = dialog.getByRole('list', { name: 'This transfer' }).getByRole('listitem');
    const item = dialog.getByRole('list', { name: 'Matching transfers' }).getByRole('listitem');
    return { ...opened, dialog, own, item };
  };

  it('a transfer with one side is Unlinked, with no line between sides and no Split', async () => {
    const { panel } = await openLinkTransfer();
    expect(panel.getByRole('separator').elements()).toHaveLength(0);
    expect(panel.getByRole('button', { name: 'Split' }).query()).toBeNull();
  });

  it('Link Transfer shows the transfer itself above the search, as a card of the list without a button', async () => {
    const { own } = await linkDialog();
    await expect.element(own.getByText('This transfer')).toBeVisible();
    await expect.element(own.getByText('Black', { exact: true })).toBeVisible();
    await expect.element(own.getByText('100.00 EUR')).toBeVisible();
    await expect.element(own.getByText('Withdrawn')).toBeVisible();
    expect(own.getByRole('button').query()).toBeNull();
  });

  it('a candidate in another currency also stands in the currency of this transfer; the account names the card, and the description stands whole under its values', async () => {
    const { own, item, candidates } = await linkDialog();
    await expect.element(item.getByText('2,500.00 CZK')).toBeVisible();
    await expect.element(item.getByText('\u2248 99.50 EUR')).toBeVisible();
    expect(own.getByText('\u2248').query()).toBeNull();
    await expect.element(item.getByText('Koruna', { exact: true })).toBeVisible();
    await expect.element(item.getByText('2025-03-12')).toBeVisible();
    await expect.element(item.getByText(LONG_DESCRIPTION)).toBeVisible();
    expect(candidates).toHaveBeenLastCalledWith(1, '');
  });

  it('typing a search asks once, after the last keystroke, and why the candidates could not be found stands in place of "No matching transfers"', async () => {
    const { dialog, item, candidates } = await linkDialog();
    await expect.element(item.getByText('2,500.00 CZK')).toBeVisible();
    candidates.mockClear();
    await userEvent.type(dialog.getByRole('textbox', { name: 'Search' }), 'nothing');
    await expect.element(dialog.getByText('No matching transfers')).toBeVisible();
    expect(candidates.mock.calls).toEqual([[1, 'nothing']]);

    candidates.mockResolvedValueOnce({ ok: false, issues: [{ message: 'Not found id=1' }] });
    await dialog.getByRole('textbox', { name: 'Search' }).fill('gone');
    await expect.element(dialog.getByText('Not found id=1')).toBeVisible();
    expect(dialog.getByText('No matching transfers').query()).toBeNull();
  });

  it('Merge in Link Transfer merges the chosen transfer, and the table reloads', async () => {
    const { dialog, item, list, merge } = await linkDialog();
    await expect.element(item.getByText('2,500.00 CZK')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Search' }).fill('koruna');
    const calls = list.mock.calls.length;
    await dialog.getByRole('button', { name: 'Merge' }).click();

    await expect.poll(() => merge.mock.calls).toEqual([[1, 7]]);
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.poll(() => list.mock.calls.length).toBeGreaterThan(calls);
  });

  it('in a high window This transfer and the search stay in place over a long list; in a low one they scroll with it', async () => {
    const found = Array.from({ length: 12 }, (_, index) => ({ ...incomingOnly(10 + index), approx_amount: null }));
    const candidates = vi.fn<Api['transfers']['candidates']>(() => Promise.resolve({ ok: true as const, data: found }));
    for (const [height, pinned] of [
      [800, true],
      [400, false],
    ] as const) {
      await browser.viewport(414, height);
      installApi({ transfers: { list: recordingList([outgoingOnly(1)]), candidates } });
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
      const ownAndSearch = own.element().parentElement as HTMLElement;
      const firstItemTop = items.first().element().getBoundingClientRect().top;
      const listStartsUnderSearch = firstItemTop >= ownAndSearch.getBoundingClientRect().bottom;
      expect(listStartsUnderSearch).toBe(true);
      items.last().element().scrollIntoView();
      const moved = top - own.element().getBoundingClientRect().top;
      if (pinned) expect(moved).toBe(0);
      else expect(moved).toBeGreaterThan(100);
      await screen.unmount();
    }
    await browser.viewport(414, 896);
  });

  it('a transfer with both sides is split from Split, and the table reloads', async () => {
    const list = recordingList();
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
  const openDetailsOfTransferToKoruna = async () => {
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByText('To koruna').click();
    return {
      screen,
      fees: screen.getByRole('complementary', { name: 'Transfer Details' }).getByRole('region', { name: 'Fees' }),
    };
  };

  it('the details show the fees of the transfer, asked for in the currency of the header, with the percent in the title', async () => {
    const of = feesOf([commission, hidden], 1.4);
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of } });
    const { fees } = await openDetailsOfTransferToKoruna();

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
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of, candidates, link } });
    const { screen, fees } = await openDetailsOfTransferToKoruna();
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
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of: feesOf([], null), candidates } });
    const { screen, fees } = await openDetailsOfTransferToKoruna();

    await fees.getByRole('button', { name: 'Tax' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Add Tax' }).getByText('No matching taxes')).toBeVisible();
    expect(candidates).toHaveBeenCalledWith('taxes', 'transfers', 3, '');
  });

  it('the remove button of a line asks first, and Remove unlinks the fee; Cancel keeps it', async () => {
    const of = feesOf([commission, hidden], 1.4);
    const unlink = vi.fn<Api['fees']['unlink']>(() => Promise.resolve({ ok: true, data: 1 }));
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of, unlink } });
    const { screen, fees } = await openDetailsOfTransferToKoruna();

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
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of: feesOf([commission], 1), unlink } });
    const { screen, fees } = await openDetailsOfTransferToKoruna();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    const confirm = screen.getByRole('dialog', { name: 'Remove Fee' });
    await confirm.getByRole('button', { name: 'Remove' }).click();
    await expect.element(confirm.getByText('Not found id=5')).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    await fees.getByRole('button', { name: 'Remove Commission 5.00 EUR' }).click();
    await expect.element(confirm.getByText(/from this transfer/)).toBeVisible();
    expect(confirm.getByText('Not found id=5').elements()).toHaveLength(0);
  });

  it('Confirm Deletion ignores the fees of a record asked for before: the dialog waits for a late answer of the transfer to koruna, Up shows the transfer before it, and the late answer does not change the note', async () => {
    let answerOfTransferToKoruna: (counts: { commissions: number; taxes: number }) => void = () => {};
    const counts = vi.fn<Api['fees']['counts']>((_table, selection) =>
      (selection as number[])[0] === 3
        ? new Promise((resolve) => {
            answerOfTransferToKoruna = resolve;
          })
        : Promise.resolve({ commissions: 0, taxes: 0 }),
    );
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of: feesOf([], null), counts } });
    const { screen } = await openDetailsOfTransferToKoruna();
    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    const confirm = screen.getByRole('dialog', { name: 'Confirm Deletion' });

    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => counts.mock.calls.length).toBe(1);
    expect(confirm.elements()).toHaveLength(0);
    await userEvent.keyboard('{ArrowUp}');
    await panel.getByRole('button', { name: 'Delete' }).click();
    await expect.poll(() => counts.mock.calls.length).toBe(2);
    expect(counts.mock.calls[1][1]).toEqual([2]);
    answerOfTransferToKoruna({ commissions: 2, taxes: 1 });

    await expect.element(confirm.getByText(/cannot be undone/)).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(confirm.getByText(/linked to nothing/).elements()).toHaveLength(0);
  });

  it('Add Transfer and Edit Transfer have nothing about fees', async () => {
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of: feesOf([commission], 1) } });
    const { screen } = await openDetailsOfTransferToKoruna();

    await screen.getByRole('complementary', { name: 'Transfer Details' }).getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Transfer' });
    await expect.element(dialog).toBeVisible();
    expect(dialog.getByText(/Fees|Commission|Tax/).elements()).toHaveLength(0);
  });

  it('Confirm Deletion says how many commissions and taxes of the transfer stay; nothing of them without fees', async () => {
    const counts = vi.fn<Api['fees']['counts']>(() => Promise.resolve({ commissions: 2, taxes: 1 }));
    installApi({ transfers: { list: recordingList(ROWS) }, fees: { of: feesOf([], null), counts } });
    const { screen } = await openDetailsOfTransferToKoruna();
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

describe('Transfers page and the transactions of the sides', () => {
  it('Edit of a transfer with a linked side disables its account, date, and currency, and not its amount', async () => {
    installApi({
      transfers: { list: recordingList([outgoingOnly(2, { sent_transaction_id: 5 })]) },
      transactionLinks: { of: () => Promise.resolve(null) },
    });
    const screen = await render(page());
    await screen.getByRole('table', { name: 'Transfers' }).getByRole('button', { name: 'Edit' }).click();

    const dialog = screen.getByRole('dialog', { name: 'Edit Transfer' });
    await expect.element(dialog.getByRole('textbox', { name: 'Sent Amount *' })).toBeEnabled();
    await expect
      .element(dialog.getByRole('region', { name: 'From · Sender' }).getByRole('combobox', { name: 'Account *' }))
      .toBeDisabled();
  });

  it('each side of a transfer shows its own transaction', async () => {
    const of = vi.fn((_table: string, _id: number, direction?: string) =>
      Promise.resolve({
        id: direction === 'outgoing' ? 5 : 6,
        status: 'approved' as const,
        bank_description: direction === 'outgoing' ? 'To savings' : 'From checking',
        bank_counterparty: null,
        bank_original_amount: null,
        bank_original_currency: null,
      }),
    );
    installApi({
      transfers: { list: recordingList([transfer(1, { sent_transaction_id: 5, received_transaction_id: 6 })]) },
      transactionLinks: { of: of },
    });
    const screen = await render(page());

    await screen.getByRole('table', { name: 'Transfers' }).getByText('Rent').click();

    const panel = screen.getByRole('complementary', { name: 'Transfer Details' });
    await expect.element(panel.getByRole('region', { name: 'Sent Transaction' }).getByText('To savings')).toBeVisible();
    await expect
      .element(panel.getByRole('region', { name: 'Received Transaction' }).getByText('From checking'))
      .toBeVisible();
  });
});
