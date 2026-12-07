import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import type { Api } from '@ipc/contract';
import type { AccountChoice } from '@services';
import { CardsPage } from '../../../src/pages/CardsPage';
import { installFakeApi } from '../fake-api';
import { PageLinksContext } from '../../../src/pages/data/relations';

type CardRow = Awaited<ReturnType<Api['cards']['list']>>['items'][number];

/** An account as `accounts.choices()` answers it. */
const account = (id: number, fields: Partial<AccountChoice> = {}): AccountChoice => ({
  id,
  institution_id: 1,
  institution_name: 'Fio',
  institution_kind: 'bank',
  name: 'Main',
  label: 'Fio - Main CZK 47••••3344',
  currency: 'CZK',
  account_number: '4711223344/2010',
  iban: null,
  status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** Main of Fio, Universal of Wise, and Wallet of Cash. */
const accountChoices = () =>
  Promise.resolve([
    account(5, {
      institution_id: 0,
      institution_name: 'Cash',
      institution_kind: 'cash',
      name: 'Wallet',
      label: 'Cash - Wallet',
      currency: null,
      account_number: null,
    }),
    account(4),
    account(6, {
      institution_id: 2,
      institution_name: 'Wise',
      name: 'Universal',
      label: 'Wise - Universal',
      currency: null,
      account_number: null,
    }),
  ]);

/** The card Black of Main, as the list answers it. */
const card = (id: number, fields: Partial<CardRow> = {}): CardRow => ({
  id,
  account_id: 4,
  account: 'Fio - Main CZK 47••••3344',
  name: 'Black',
  currency: 'CZK',
  last_four: '0727',
  status: 'active',
  institution_id: 1,
  institution_name: 'Fio',
  institution_kind: 'bank',
  account_name: 'Main',
  account_currency: 'CZK',
  account_number: '4711223344/2010',
  iban: null,
  account_status: 'active',
  created_at: 0,
  updated_at: 0,
  origin: 'manual',
  ...fields,
});

/** A `cards.list` that answers with these rows and records every request. */
const listStub = (items: CardRow[]) =>
  vi.fn<Api['cards']['list']>(() => Promise.resolve({ items, total: items.length, totalPages: 1, page: 1, size: 10 }));

const installApi = (methods: Partial<Api['cards']>) =>
  installFakeApi({
    accounts: { choices: accountChoices },
    currencies: {
      list: () =>
        Promise.resolve({
          items: ['CZK', 'EUR'].map((code, index) => ({
            id: index + 1,
            code,
            name: code,
            symbol: code,
            default: true,
            priority: null,
            created_at: 0,
            updated_at: 0,
            origin: 'preloaded' as const,
          })),
          total: 2,
          totalPages: 1,
          page: 1,
          size: 2,
          defaultCount: 2,
        }),
    },
    cards: { list: listStub([card(1)]), ...methods },
  });

describe('Cards page', () => {
  it('the table of cards shows Institution, Name, Number, Currency, Account, and Status', async () => {
    installApi({
      list: listStub([
        card(1),
        card(2, {
          name: 'Old',
          last_four: '0411',
          status: 'closed',
          currency: null,
          account_id: 6,
          account: 'Wise - Universal',
          institution_id: 2,
          institution_name: 'Wise',
          account_name: 'Universal',
          account_currency: null,
          account_number: null,
        }),
      ]),
    });
    const screen = await render(<CardsPage />);

    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cards');
    const table = screen.getByRole('table', { name: 'Cards' });
    await expect.element(table.getByText('Black')).toBeVisible();
    expect(
      table
        .getByRole('columnheader')
        .elements()
        .map((header) => header.textContent),
    ).toEqual(['Institution', 'Name', 'Number', 'Currency', 'Account', 'Status']);
    const black = table.getByRole('row').filter({ hasText: 'Black' });
    await expect.element(black.getByRole('img', { name: 'Bank' })).toBeVisible();
    await expect.element(black.getByRole('img', { name: 'Card' })).toBeVisible();
    await expect.element(black.getByText('•• 0727')).toBeVisible();
    await expect.element(black.getByText('Active')).toBeVisible();
    expect(black.element().textContent).toContain('MainCZK47••••3344');
    expect(black.element().textContent).not.toContain('Fio -');
    const old = table.getByRole('row').filter({ hasText: 'Old' });
    await expect.element(old.getByText('Multi-currency')).toBeVisible();
    await expect.element(old.getByText('Closed')).toBeVisible();
  });

  it('Add of a card lists the accounts of every institution but Cash and offers Multi-currency', async () => {
    const create = vi.fn<Api['cards']['create']>(() => Promise.resolve({ ok: true as const, data: {} as never }));
    installApi({ create });
    const screen = await render(<CardsPage />);
    await screen.getByRole('button', { name: 'Add' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Add Card' });

    await dialog.getByRole('combobox', { name: 'Account *' }).click();
    const options = screen
      .getByRole('option')
      .elements()
      .map((option) => option.textContent);
    expect(options).toEqual(['Fio - Main CZK 47••••3344', 'Wise - Universal']);
    await screen.getByRole('option', { name: /Universal/ }).click();
    await dialog.getByRole('textbox', { name: 'Name *' }).fill('Black');
    const currency = dialog.getByRole('combobox', { name: 'Currency *' });
    await expect.element(currency).toHaveTextContent('Multi-currency');
    const lastFour = dialog.getByRole('textbox', { name: 'Last Four Digits *' });
    await lastFour.fill('07a-274');
    await expect.element(lastFour).toHaveValue('0727');
    await expect.element(dialog.getByRole('radio', { name: 'Active' })).toBeChecked();
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect.element(dialog).not.toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({
      account_id: 6,
      name: 'Black',
      currency: null,
      last_four: '0727',
      status: 'active',
    });
  });

  it('Account of the card details opens Accounts filtered by the account', async () => {
    installApi({});
    const open = vi.fn();
    const screen = await render(
      <PageLinksContext value={{ open }}>
        <CardsPage />
      </PageLinksContext>,
    );
    await screen.getByRole('table', { name: 'Cards' }).getByText('Black').click();
    const panel = screen.getByRole('complementary', { name: 'Card Details' });
    await panel.getByRole('button', { name: /Main/ }).click();
    expect(open).toHaveBeenCalledWith({ page: 'data/accounts', filters: { institution_id: ['1'] }, details: 4 });
  });
});
